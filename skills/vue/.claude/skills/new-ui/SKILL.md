---
name: new-ui
description: Only use when the user types /new-ui. Builds a complete page for an existing API or database table, including access rules, navigation and tests. For any other UI request use the project's UI skill directly, like servicestack-react or servicestack-vue.
argument-hint: "[/route, Request DTO or table] [how it should look or work]"
disable-model-invocation: true
---

# New UI

Build a complete, working page for:

> $ARGUMENTS

If there's nothing above, use what was typed after `/new-ui`, or ask which API or table it's for. Read `AGENTS.md` and the project's UI skill first, `servicestack-react` or `servicestack-vue`, which have the rules and how to use each component. Follow `AGENTS.md` where it differs.

## 1. Find the APIs

Find the name in the C# DTOs in `MyApp.ServiceModel`:

| Given | It's for |
|---|---|
| `/api/CreateBooking` or `CreateBooking` | That Request DTO |
| Another route, like `/bookings/{Id}` | The Request DTO with that `[Route]`. If several have it, use all of them |
| A table's data model, like `Booking` | Every API that uses it in `QueryDb<Booking>`, `ICreateDb<Booking>`, `IUpdateDb<Booking>`, `IPatchDb<Booking>` or `IDeleteDb<Booking>` |

Note who can call each API, its inputs and what it returns. If the name doesn't exist, suggest similar ones and ask. Don't add or change APIs. If one that's needed is missing, build what's possible and say that `/new-api` can add it.

## 2. Choose the components

**For AutoQuery APIs**, use `AutoQuerySchema`. It has filters, sorting, paging and the create, edit and delete forms for the APIs that exist, and only offers what the signed in user can access.

- If the table has several APIs of the same kind, like one for a user's own rows and one for everyone's, `type` uses the first of each that the user can access. Build a page for each Query API instead, as grids on the same page share paging and filters in the URL. Link the pages to each other, give each grid its own `id` and name its `apis`, only including those that work on its rows
- Show the columns people need to recognize and compare rows, not ids of other tables or audit fields, and hide the less important ones on small screens
- Without a Query API there's nothing to list, so only build the forms
- If only one AutoQuery API was asked for, use a grid with only that API in `apis` for a query, `AutoCreateForm` to create, or `AutoEditForm` to update or delete a row loaded with the table's Query API

**For normal APIs**, that don't use AutoQuery, use `AutoForm`. It creates the form from the Request DTO, including validation errors, and calls the API. Show the response from its success event.

If the API only returns data and has no inputs, or can be called without them, also call it when the page opens so there's something to see.

Design how a response is shown for what it contains: a table for rows, prominent figures for totals, a message for an action. Handle loading, errors and no results.

Only build it by hand, with the API client and input components, if the description asks for something these can't do, like cards, a calendar or editing in place. Keep using the Auto forms for creating and editing if they fit.

## 3. Add the page

- Follow the most similar page for its location, layout and styles
- Protect it with the same access as its Query API, or its only API. Don't show a grid, form or link to users who can't use it
- Add it to the navigation, next to similar pages
- Display values as text. Never use `dangerouslySetInnerHTML` or `v-html` for data

## 4. Verify

1. Run the frontend checks, tests and production build
2. Add a test for any logic you wrote. The Auto components don't need their own
3. Start the App and check the page with the script in this skill's folder:

   ```bash
   node .claude/skills/new-ui/check-page.mjs /bookings
   ```

   It opens the page as each development user and without signing in, reports errors, failed requests and redirects, and saves screenshots, including dark mode and a small screen. Check that only the right users can open it, and look at the screenshots
4. If the page can change data, try it by creating, editing and deleting a row as one of its users. Write the steps in a file outside the project, and remove any rows they leave behind:

   ```js
   // node .claude/skills/new-ui/check-page.mjs /bookings --users employee@email.com --run /tmp/steps.mjs
   export default async ({ page, shot }) => {
       await page.getByRole('button', { name: 'Create Booking' }).click()
       await page.getByLabel('Name').fill('Test')
       await shot('create') // saves a screenshot
   }
   ```

5. Stop the App

## 5. Report

Give the page's URL, who can open it and what they can do on it. List any assumptions, and anything that wasn't checked, such as when the script couldn't run. Don't commit the changes unless asked.
