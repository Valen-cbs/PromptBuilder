# Promptfold

A local-first notebook for the instructions you keep rewriting and the context that changes every time.

![The Creative brief notebook with a variable input and editable prompt preview](docs/workspace.png)

## The idea

A creative strategist might use the same brief format for ten campaigns. The audience, product, and launch notes change every time. Promptfold gives those two kinds of writing separate places in one prompt.

| In the workspace | In a creative brief |
| --- | --- |
| **Project** groups related prompts | Content studio |
| **Prompt** defines a repeatable task | Creative brief |
| **Static block** holds reusable instructions | “Organize the brief into objective, audience, message, tone, and deliverables.” |
| **Variable block** holds context for this run | Paste the new campaign notes here. |

The notebook supplies the order. The project tree supplies the organization. Your destination can be any chat, editor, or tool that accepts plain text.

## Try it

1. Open **Creative brief** in the starter workspace.
2. Paste your notes under **Variables**. The live preview updates as you type.
3. Choose **Copy prompt** and paste the assembled text into your preferred tool.

Choose **Add block** and select **Static text** or **Variable text**. The clipboard contains each nonempty block’s text in order, with a blank line between blocks. Reorder blocks from their options menus.

Use the plus beside **Projects** to create a project, then **New prompt** to add a task. Star frequent prompts for quick access or search the workspace by prompt name, project, or description.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To type-check, build, and preview the production app:

```sh
npm run build
npm run preview
```

## Where your prompts live

React and TypeScript power the editor. Tailwind CSS and a token-based stylesheet define the workspace. Promptfold saves edits to `localStorage` on the current browser and origin. Clearing site data removes those edits. Variable blocks retain their most recent values until you replace them.

Assembly runs entirely in the browser. Copying a prompt is the handoff to your chosen tool. Clipboard access works on localhost or HTTPS and depends on browser permission.

Variables can have optional names to help you find the right field. Names appear in the editor and stay out of the copied prompt.

## Settings and account screens

Settings offers English, Spanish, French, Portuguese, Italian, German, Russian, Simplified Chinese, and Japanese. The selected language applies to the interface and is stored in the current browser. Project names, prompt content, and starter examples are kept as written.

Sign-in and account creation are frontend screens with disabled fields. Supabase, credential handling, sessions, roles, permissions, and database access are pending a separate integration.


## Run tests

- `npm test` runs the isolated component, endpoint and database tests. The tests simulate MongoDB and Supabase responses and run without cloud credentials.
- `npm run test:render` checks the published app, the MongoDB connection, the public catalog and session requirements. Set `PROMPTFOLD_URL` to check a different deployment.

GitHub Actions runs the isolated tests and the production build on pushes and pull requests.

