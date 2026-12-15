import type { Language } from './i18n';

export const promptEditingText = {
  en: 'Paste a template with {variable names} or [variable names], then choose Fill in to enter their values.',
  es: 'Pegá una plantilla con {nombres de variables} o [nombres de variables] y usá Completar para ingresar sus valores.',
  fr: 'Collez un modèle avec des {noms de variables} ou des [noms de variables], puis choisissez Remplir pour saisir leurs valeurs.',
  pt: 'Cole um modelo com {nomes de variáveis} ou [nomes de variáveis] e selecione Preencher para inserir os valores.',
  it: 'Incolla un modello con {nomi delle variabili} o [nomi delle variabili] e scegli Compila per inserire i valori.',
  de: 'Füge eine Vorlage mit {Variablennamen} oder [Variablennamen] ein und wähle Ausfüllen, um Werte einzugeben.',
  ru: 'Вставьте шаблон с {именами переменных} или [именами переменных] и нажмите «Заполнить», чтобы ввести значения.',
  'zh-Hans': '粘贴带有 {变量名} 或 [变量名] 的模板，再选择“填写”输入变量值。',
  ja: '{変数名} または [変数名] を含むテンプレートを貼り付け、「入力する」で値を設定します。'
} satisfies Record<Language, string>;
