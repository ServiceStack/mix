---
name: new-api
description: Only use when the user types /new-api. Adds new APIs from a description, including their DTOs, any tables and migrations, access rules and tests. For any other request use the autoquery or servicestack-api skill directly.
argument-hint: "[what the APIs should do and who can use them]"
disable-model-invocation: true
---

# New API

Add complete, tested APIs for:

> $ARGUMENTS

If there's no description above, use what was typed after `/new-api`, or ask what the APIs should do and who can use them. The other skills and `AGENTS.md` have the rules for writing the code, so read them as described below. Follow `AGENTS.md` where it differs.

## 1. Understand

- Read `AGENTS.md` and the existing feature that's most like this one, including its tests
- Check that an existing API or table doesn't already do this. If one does, extend it instead of adding another
- Decide who can call each API, and whether users are limited to their own rows. If the description doesn't say, use the same access as APIs with similar data and list it as an assumption. Ask if there's nothing similar, or if a wrong guess would make private data public

## 2. Choose how to implement it

| Needs | Use | Where |
|---|---|---|
| To store, change or query rows in a table | `autoquery` skill | `MyApp.ServiceModel`, with a migration in `MyApp/Migrations` if tables change |
| Anything else, like calculations, reports or calling another system | `servicestack-api` skill | `MyApp.ServiceModel` and `MyApp.ServiceInterface` |

Many features need both. Read the skill before writing its part, and only add the files that are needed. AutoQuery APIs don't need a Service.

Read `servicestack-jobs` for emails, slow or scheduled work and `servicestack-uploads` for files, if the project has them.

Only change tables by adding a migration, then running it locally. It's committed with the code and run again when deploying, so production gets the same schema that was tested.

Only add UI if the description asks for it, using the project's UI skill.

## 3. Verify

1. Run any new migrations with `npm run migrate` in `MyApp`, then `npm run check:app` and fix what it reports
2. Add tests for each API, including that users without access are refused and, if rows have an owner, that other users can't read or change them
3. Run all backend tests
4. Call each new API with the `api` task in the `servicestack-api` skill, as a user with access and one without
5. Start the App to update the generated DTOs, then stop it

## 4. Report

List each API with its HTTP method, route and who can call it, any migrations to commit with the code, then any assumptions made and anything that failed or wasn't checked. Don't commit the changes unless asked.
