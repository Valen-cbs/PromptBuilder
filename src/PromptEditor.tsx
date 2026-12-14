import { useLayoutEffect, useRef, useState, type ClipboardEvent, type CSSProperties, type KeyboardEvent } from 'react';
import { Check, Copy, Pencil, Plus, SquareDashed, X } from 'lucide-react';
import { messages, type Language } from './i18n';
import { assemble, filledPromptParts, parsePastedPrompt, replaceVariable, variableReference, variableReferences, type PromptContent } from './model';
import { promptEditingText } from './promptEditingText';

const labels = {
  en: ['Prompt', 'Write your prompt…', 'Variables', 'Add variable', 'Variable name', 'Value', 'Fill in', 'Edit', 'Remove variable', 'Variable'],
  es: ['Prompt', 'Escribí tu prompt…', 'Variables', 'Agregar variable', 'Nombre de la variable', 'Valor', 'Completar', 'Editar', 'Quitar variable', 'Variable'],
  fr: ['Prompt', 'Écrivez votre prompt…', 'Variables', 'Ajouter une variable', 'Nom de la variable', 'Valeur', 'Remplir', 'Modifier', 'Supprimer la variable', 'Variable'],
  pt: ['Prompt', 'Escreva seu prompt…', 'Variáveis', 'Adicionar variável', 'Nome da variável', 'Valor', 'Preencher', 'Editar', 'Remover variável', 'Variável'],
  it: ['Prompt', 'Scrivi il tuo prompt…', 'Variabili', 'Aggiungi variabile', 'Nome della variabile', 'Valore', 'Compila', 'Modifica', 'Rimuovi variabile', 'Variabile'],
  de: ['Prompt', 'Schreibe deinen Prompt…', 'Variablen', 'Variable hinzufügen', 'Variablenname', 'Wert', 'Ausfüllen', 'Bearbeiten', 'Variable entfernen', 'Variable'],
  ru: ['Промпт', 'Напишите промпт…', 'Переменные', 'Добавить переменную', 'Имя переменной', 'Значение', 'Заполнить', 'Редактировать', 'Удалить переменную', 'Переменная'],
  'zh-Hans': ['提示词', '输入提示词…', '变量', '添加变量', '变量名称', '值', '填写', '编辑', '移除变量', '变量'],
  ja: ['プロンプト', 'プロンプトを入力…', '変数', '変数を追加', '変数名', '値', '入力する', '編集', '変数を削除', '変数']
} satisfies Record<Language, string[]>;

type Variable = PromptContent['variables'][number];

function withVariableColors(variables: Variable[]) {
  const indices = new Map<string, number>();
  const used = new Set<number>();
  for (const { name, colorIndex } of variables) {
    if (colorIndex !== undefined && Number.isSafeInteger(colorIndex) && colorIndex >= 0 && !used.has(colorIndex)) {
      indices.set(name, colorIndex);
      used.add(colorIndex);
    }
  }
  let next = 0;
  return variables.map(variable => {
    const saved = indices.get(variable.name);
    if (saved !== undefined) return { ...variable, colorIndex: saved };
    while (used.has(next)) next++;
    return { ...variable, colorIndex: next++ };
  });
}

function variableHue(index: number) {
  // Consecutive variables get well-spaced hues, even as the palette grows.
  return String((250 + index * 137.508) % 360);
}

function isLine(node: Node) {
  return node instanceof HTMLElement && (node.tagName === 'DIV' || node.tagName === 'P');
}

function readEditor(root: HTMLElement) {
  const references = new Set<string>();
  function read(parent: Node): string {
    let text = '';
    let previousWasLine = false;
    for (const node of parent.childNodes) {
      const line = isLine(node);
      if ((text || previousWasLine) && (line || previousWasLine)) text += '\n';
      if (node instanceof HTMLElement && node.dataset.variable) {
        references.add(node.dataset.variable);
        text += variableReference(node.dataset.variable);
      } else if (node instanceof HTMLBRElement) {
        // Browsers pad the last editable line with a break so it can hold a cursor.
        if (node !== parent.lastChild) text += '\n';
      } else if (node.nodeType === Node.TEXT_NODE) {
        text += (node.textContent ?? '').replaceAll('\u00a0', ' ');
      } else {
        text += read(node);
      }
      previousWasLine = line;
    }
    return text;
  }
  return { body: read(root), references };
}

function createChip(name: string, caption: string) {
  const chip = document.createElement('span');
  chip.className = 'inline-variable-chip';
  chip.contentEditable = 'false';
  chip.dataset.variable = name;
  chip.tabIndex = 0;
  chip.setAttribute('role', 'button');
  chip.textContent = caption;
  return chip;
}

function chipIn(target: EventTarget | null) {
  return target instanceof HTMLElement ? target.closest<HTMLElement>('[data-variable]') : null;
}

function writeEditor(root: HTMLElement, content: PromptContent, captions: Map<string, string>) {
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const match of variableReferences(content.body)) {
    const caption = captions.get(match[1]);
    if (caption === undefined) continue;
    fragment.append(content.body.slice(cursor, match.index), createChip(match[1], caption));
    cursor = match.index + match[0].length;
  }
  const tail = content.body.slice(cursor);
  if (tail) fragment.append(tail);
  if (tail.endsWith('\n')) fragment.append(document.createElement('br'));
  root.replaceChildren(fragment);
}

export function PromptEditor({ content, language, onChange }: {
  content: PromptContent;
  language: Language;
  onChange: (content: PromptContent) => void;
}) {
  const t = messages[language];
  const pasteHint = promptEditingText[language];
  const [prompt, placeholder, variablesLabel, addLabel, nameLabel, valueLabel, fillLabel, editLabel, removeLabel, variableLabel] = labels[language];
  const editor = useRef<HTMLDivElement>(null);
  const selection = useRef<Range | null>(null);
  const activeChip = useRef<HTMLElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const valueGroup = useRef<HTMLDivElement>(null);
  const removedVariables = useRef(new Map<string, Variable>());
  const [fill, setFill] = useState(false);
  const [naming, setNaming] = useState<{ original: string; name: string } | null>(null);
  const [copyStatus, setCopyStatus] = useState<'' | 'copied' | 'error'>('');
  const referencedNames = new Set(Array.from(variableReferences(content.body), match => match[1]));
  const variables = withVariableColors(content.variables.filter(variable => referencedNames.has(variable.name)));
  const automaticName = (number: number) => variableLabel + ' ' + number.toLocaleString(language);
  const captions = new Map(variables.map(variable => [
    variable.name, variable.autoNumber ? automaticName(variable.autoNumber) : variable.name
  ]));
  const hues = new Map(variables.map(variable => [variable.name, variableHue(variable.colorIndex)]));
  const output = fill ? filledPromptParts(content) : [];

  useLayoutEffect(() => {
    const root = editor.current;
    if (!root || fill) return;
    let nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-variable]'));
    const expected = Array.from(variableReferences(content.body), match => match[1]).filter(name => captions.has(name));
    if (readEditor(root).body !== content.body || nodes.map(node => node.dataset.variable).join('\n') !== expected.join('\n')) {
      writeEditor(root, content, captions);
      selection.current = null;
      nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-variable]'));
    }
    for (const node of nodes) {
      const name = node.dataset.variable!;
      const caption = captions.get(name);
      if (caption && node.textContent !== caption) node.textContent = caption;
      const hue = hues.get(name) ?? '';
      if (node.style.getPropertyValue('--variable-hue') !== hue) node.style.setProperty('--variable-hue', hue);
    }
  });

  useLayoutEffect(() => {
    if (naming) nameInput.current?.select();
  }, [naming?.original]);

  function update(next: PromptContent) {
    onChange(next);
    setCopyStatus('');
  }

  function rememberSelection() {
    const current = window.getSelection();
    if (current?.rangeCount && editor.current?.contains(current.anchorNode) && editor.current.contains(current.focusNode)) {
      const range = current.getRangeAt(0);
      if (!chipIn(range.startContainer.parentElement) && !chipIn(range.endContainer.parentElement)) selection.current = range.cloneRange();
    }
  }

  function editRange(root: HTMLElement) {
    root.focus();
    const range = selection.current;
    if (range && root.contains(range.startContainer) && root.contains(range.endContainer)) return range;
    const end = document.createRange();
    end.selectNodeContents(root);
    end.collapse(false);
    return end;
  }

  function placeCaret(node: Node, after: boolean) {
    const range = document.createRange();
    if (after) range.setStartAfter(node);
    else range.setStartBefore(node);
    range.collapse(true);
    const current = window.getSelection();
    current?.removeAllRanges();
    current?.addRange(range);
    selection.current = range.cloneRange();
  }

  function commitEditor(available: Variable[] = variables) {
    const root = editor.current;
    if (!root) return;
    const { body, references } = readEditor(root);
    const byName = new Map(available.map(variable => [variable.name, variable]));
    for (const variable of available) {
      if (!references.has(variable.name)) removedVariables.current.set(variable.name, variable);
    }
    const next = Array.from(references).flatMap(name => {
      const variable = byName.get(name) ?? removedVariables.current.get(name);
      return variable ? [variable] : [];
    });
    if (naming && !references.has(naming.original)) setNaming(null);
    update({ body, variables: withVariableColors(next) });
  }

  function addVariable() {
    const root = editor.current;
    if (!root) return;
    let number = 1;
    while (referencedNames.has(automaticName(number)) || Array.from(captions.values()).includes(automaticName(number))) number++;
    const name = automaticName(number);
    const range = editRange(root);
    const chip = createChip(name, name);
    range.deleteContents();
    range.insertNode(chip);
    placeCaret(chip, true);
    commitEditor([...variables, { name, value: '', autoNumber: number }]);
  }

  function openName(chip: HTMLElement) {
    const name = chip.dataset.variable;
    if (!name || !captions.has(name)) return;
    activeChip.current = chip;
    setNaming({ original: name, name: captions.get(name)! });
  }

  function removeChip(chip: HTMLElement) {
    editor.current?.focus();
    placeCaret(chip, false);
    chip.remove();
    commitEditor();
  }

  function handleEditorKey(event: KeyboardEvent<HTMLDivElement>) {
    const chip = chipIn(event.target);
    if (!chip) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openName(chip);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeChip(chip);
    }
  }

  function paste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (!text) return;
    const pasted = parsePastedPrompt(text);
    if (pasted.variables.length) {
      const pasteCaptions = new Map(captions);
      for (const variable of pasted.variables) {
        if (pasteCaptions.has(variable.name)) continue;
        removedVariables.current.set(variable.name, variable);
        pasteCaptions.set(variable.name, variable.name);
      }
      const staging = document.createElement('div');
      writeEditor(staging, pasted, new Map(pasted.variables.map(({ name }) => [name, pasteCaptions.get(name)!])));
      // Building the markup with text nodes keeps clipboard HTML out of the editor.
      if (document.execCommand('insertHTML', false, staging.innerHTML)) {
        rememberSelection();
        commitEditor();
        return;
      }
      rememberSelection();
      const range = editRange(event.currentTarget);
      const nodes = document.createDocumentFragment();
      nodes.append(...staging.childNodes);
      const last = nodes.lastChild!;
      range.deleteContents();
      range.insertNode(nodes);
      placeCaret(last, true);
      commitEditor();
      return;
    }
    if (document.execCommand('insertText', false, text)) return;
    rememberSelection();
    const range = editRange(event.currentTarget);
    const node = document.createTextNode(text);
    range.deleteContents();
    range.insertNode(node);
    placeCaret(node, true);
    commitEditor();
  }

  const enteredName = naming?.name.replace(/[{}|\r\n]/g, '').trim() ?? '';
  const duplicate = !!naming && enteredName !== naming.original &&
    (referencedNames.has(enteredName) || Array.from(captions.entries()).some(([name, caption]) => name !== naming.original && caption === enteredName));

  function rename() {
    if (!naming || !enteredName || duplicate) return;
    if (enteredName !== captions.get(naming.original)) {
      update({
        body: replaceVariable(content.body, naming.original, variableReference(enteredName)),
        variables: variables.map(variable => variable.name === naming.original
          ? { name: enteredName, value: variable.value, colorIndex: variable.colorIndex } : variable)
      });
    }
    setNaming(null);
    editor.current?.focus();
  }

  function showFill() {
    setNaming(null);
    setFill(true);
    requestAnimationFrame(() => valueGroup.current?.querySelector('textarea')?.focus());
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(assemble(content));
      setCopyStatus('copied');
    } catch {
      setFill(true);
      setCopyStatus('error');
    }
  }

  return <div className="editor-workspace">
    <section className="prompt-document">
      <div className="document-header">
        <span id="prompt-body-label" className="document-label">{prompt}</span>
        <div className="editor-modes">
          <button type="button" aria-pressed={!fill} onClick={() => setFill(false)}><Pencil size={14} />{editLabel}</button>
          <button type="button" aria-pressed={fill} onClick={showFill}><SquareDashed size={15} />{fillLabel}</button>
        </div>
      </div>
      {!fill && <p id="prompt-paste-hint" className="prompt-paste-hint">{pasteHint}</p>}
      <div hidden={fill} ref={editor} className="prompt-body" role="textbox" aria-labelledby="prompt-body-label"
        aria-multiline="true" aria-describedby={fill ? undefined : 'prompt-paste-hint'} aria-placeholder={placeholder} data-placeholder={placeholder} contentEditable
        suppressContentEditableWarning onInput={() => { rememberSelection(); commitEditor(); }}
        onKeyDown={handleEditorKey} onKeyUp={rememberSelection} onPointerUp={rememberSelection}
        onBlur={rememberSelection} onPaste={paste} onDrop={event => event.preventDefault()}
        onClick={event => { const chip = chipIn(event.target); if (chip) openName(chip); }} />
      {fill && <>
        {variables.length > 0 && <div className="prompt-variables" ref={valueGroup}>
          <h2>{variablesLabel}</h2>
          <div className="variable-grid">{variables.map(variable => <label className="variable-card" key={variable.name}
            style={{ '--variable-hue': hues.get(variable.name) } as CSSProperties}>
            <span><SquareDashed size={15} />{captions.get(variable.name)}</span>
            <textarea rows={2} placeholder={valueLabel} value={variable.value}
              onChange={event => update({ ...content, variables: variables.map(item =>
                item.name === variable.name ? { ...item, value: event.target.value } : item) })} />
          </label>)}</div>
        </div>}
        <p className="prompt-body prompt-output">{output.length ? output.map((part, index) =>
          part.name === undefined ? part.text : <mark className="variable-result" key={index}
            title={captions.get(part.name)} style={{ '--variable-hue': hues.get(part.name) } as CSSProperties}>{part.text}</mark>
        ) : placeholder}</p>
      </>}
      {naming && !fill && <form className="variable-naming" onSubmit={event => { event.preventDefault(); rename(); }}
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setNaming(null); editor.current?.focus(); } }}>
        <input className="field" ref={nameInput} aria-label={nameLabel} placeholder={nameLabel}
          aria-invalid={duplicate} maxLength={100} value={naming.name}
          onChange={event => setNaming({ ...naming, name: event.target.value })} />
        <button type="submit" className="lightbtn" disabled={!enteredName || duplicate}><Check size={16} />{t.saveChanges}</button>
        <button type="button" className="iconbutton" aria-label={removeLabel} title={removeLabel} onClick={() => {
          if (activeChip.current && editor.current?.contains(activeChip.current)) removeChip(activeChip.current);
          setNaming(null);
        }}><X size={17} /></button>
      </form>}
      <div className="document-actions">
        {!fill && <button className="variable-add" type="button"
          onPointerDown={event => { event.preventDefault(); rememberSelection(); }} onClick={addVariable}>
          <Plus size={17} />{addLabel}
        </button>}
        <button className="primary" type="button" disabled={fill ? !output.length : !assemble(content)} onClick={copy}>
          {copyStatus === 'copied' ? <Check /> : <Copy />}{copyStatus === 'copied' ? t.copied : t.copyPrompt}
        </button>
      </div>
    </section>
    <div role="status" className={copyStatus === 'error' ? 'copy-error' : 'sr-only'}>
      {copyStatus === 'copied' ? t.copied : copyStatus === 'error' ? t.copyError : ''}
    </div>
  </div>;
}
