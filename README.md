# Notion Routine Template Agent

A small starter agentic workflow for turning rough notes into a polished Notion-ready daily routine template.

## How to use

Run the local server, paste tasks from your Notes app, choose your day window, then click **Generate Template**.

Click **Copy Template** and paste the result into a blank Notion page.

```bash
node server.js
```

Then open `http://localhost:8000`.

## Create pages in Notion

1. Create a Notion internal integration.
2. Copy `.env.example` to `.env`.
3. Add your `NOTION_TOKEN`.
4. Add the parent page ID where new routine pages should be created.
5. Share that parent page with your Notion integration.
6. Restart `node server.js`.

Click **Create in Notion** to create the generated aesthetic routine page directly in your workspace.

The token is only used by `server.js`; it is not stored in browser JavaScript.

## Integrations

The app includes export buttons for common calendar and to-do workflows:

- **Calendar ICS**: imports into Google Calendar, Apple Calendar, Outlook, Fantastical, and Proton Calendar.
- **Google Links**: opens Google Calendar event pages for the first routine blocks.
- **Task CSV**: imports into Notion databases, TickTick, Sheets, Airtable, and similar tools.
- **Todoist CSV**: imports into Todoist projects.
- **Reminders TXT**: paste into Apple Reminders, Things, Microsoft To Do, or any checklist app.
- **Tasks JSON**: use with Shortcuts, Zapier, Make, or a custom API backend.

Direct API integrations for Google, Microsoft, Todoist, and others are possible, but they need OAuth setup and app credentials. The export buttons are the fastest no-login version.

The current version runs fully in the browser. It does not use an API key or send notes anywhere.

## What the workflow does

1. Reads each line from the notes box as a task.
2. Extracts rough durations like `45m`, `90m`, or `1 hour`.
3. Classifies tasks as deep work, quick wins, errands, or urgent.
4. Sorts tasks based on urgency, effort, and your best energy window.
5. Builds a time-blocked schedule with breaks.
6. Formats the result as a Notion-ready Markdown page with priorities, schedule, task groups, notes inbox, and reflection prompts.

## Good next upgrades

- Add an OpenAI API call for smarter task extraction from messy paragraphs.
- Save favorite Notion page styles.
- Add a template picker: student day, creator day, fitness day, deep work day.
- Add a habit tracker block and weekly review page.
- Add OAuth later if other people will use the app.
- Save daily plans in local storage.

# CalendereventGenerator
