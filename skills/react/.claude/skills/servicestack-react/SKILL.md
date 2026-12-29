---
name: servicestack-react
description: Build React UI that calls ServiceStack APIs with @servicestack/client and @servicestack/react. Use when a page or component needs to load or save data, show API errors, render forms, inputs, data grids or CRUD screens, upload files, or require users to be signed in.
---

# ServiceStack React UI

`AGENTS.md` has the rules for this project. Follow it where it differs from this skill.

All APIs are called with the generated Request DTOs in `@/lib/dtos`. If one is missing or out of date, restart the .NET App instead of editing the file.

The examples use the Bookings APIs, which not every project has.

## Look up components

The docs for the installed version are in `MyApp.Client/node_modules/@servicestack/react/docs`. `README.md` lists every component and hook with the page it's on, and each page has examples followed by every prop. `AutoQuerySchema` is in `schema-components.md`. Read the page of a component before using more than what's shown here, instead of searching the library's compiled code. If the folder doesn't exist, update `@servicestack/react` or use [react.servicestack.net](https://react.servicestack.net).

## Choose the simplest option

| Need | Use |
|---|---|
| Full CRUD screen for a table | `<AutoQuerySchema type="Booking" />` |
| Form for any API | `<AutoForm type="Hello" onSuccess={...} />` |
| Create form | `<AutoCreateForm type="CreateBooking" onSave={...} />` |
| Edit form, with delete | `<AutoEditForm type="UpdateBooking" deleteType="DeleteBooking" value={booking} />` |
| Custom form | Input components with `ApiStateContext`, below |
| Table of results | `<DataGrid items={results} />` |

`AutoQuerySchema` only shows what the signed in user can access, and its columns can be customized with `selectedColumns`, `visibleFrom`, `headerTitles`, `columnSlots` and `headerSlots`. Existing pages may use `AutoQueryGrid`, which is similar but needs the metadata of every API. Grids and Auto forms are generated from the API's metadata, so change labels, input types and validation on the C# DTOs.

```tsx
<AutoQuerySchema type="Booking" selectedColumns={['id', 'name', 'roomType', 'cost']} visibleFrom={{ roomType: 'sm' }} />

// Custom cells are given the row
<AutoQuerySchema type="Booking" columnSlots={{ name: (x: Booking) => <b>{x.name}</b> }} />

// Run code after a row is saved or deleted
<AutoQuerySchema type="Booking" onSave={(response, { operation }) => refresh()} onDelete={row => refresh()} />

// When a table has several APIs of the same kind, name the ones to use and give each grid its own id
<AutoQuerySchema id="MyLoans" apis={['QueryMyLoans', 'CreateLoan', 'UpdateLoan', 'DeleteLoan']} />

// Keep the response of a normal API to show it
<AutoForm type="GetBookingTotals" onSuccess={setTotals} />
```

## Call APIs

In components, use the client from `useClient()`. Outside of them, import `client` from `@/lib/gateway`.

`api`, `apiVoid` and `apiForm` **never throw**, so don't use `try/catch`. They return an `ApiResult` with either a `response` or an `error`:

```tsx
import { useEffect, useState } from 'react'
import { ApiResult } from '@servicestack/client'
import { useClient, ErrorSummary, Loading } from '@servicestack/react'
import { Hello, HelloResponse } from '@/lib/dtos'

export function Greeting({ name }: { name: string }) {
    const client = useClient()
    const [api, setApi] = useState<ApiResult<HelloResponse>>(new ApiResult())

    useEffect(() => {
        let current = true // ignore responses for a previous name
        void client.api(new Hello({ name })).then((r) => current && setApi(r))
        return () => {
            current = false
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- client changes on every render
    }, [name])

    if (api.error) return <ErrorSummary status={api.error} />
    return api.response ? <b>{api.response.result}</b> : <Loading />
}
```

- Use `apiVoid` for APIs that return nothing (`IReturnVoid`), like most Delete APIs
- Use `apiForm(new CreateContact(), new FormData(form))` with an empty Request DTO for file uploads
- Query APIs return `response.results`. `response.total` is 0 unless you send `include: 'total'`

## Custom forms

`ApiStateContext` gives inputs the client's loading and error state. Errors for a field are shown next to the input with the same `id`, and `ErrorSummary` shows the rest:

```tsx
import { type SyntheticEvent, useState } from 'react'
import { ApiStateContext, ErrorSummary, PrimaryButton, SelectInput, TextInput, useClient } from '@servicestack/react'
import { CreateBooking, RoomType } from '@/lib/dtos'

export function NewBooking({ onDone }: { onDone: (id: string) => void }) {
    const client = useClient()
    const [name, setName] = useState('')
    const [roomType, setRoomType] = useState<string>(RoomType.Single)

    const onSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
        e.preventDefault()
        const api = await client.api(
            new CreateBooking({ name, roomType: roomType as RoomType, roomNumber: 1, cost: 100, bookingStartDate: new Date().toISOString() }),
        )
        if (api.succeeded) onDone(api.response!.id!)
    }

    return (
        <ApiStateContext.Provider value={client}>
            <form onSubmit={onSubmit}>
                <ErrorSummary except="name,roomType" />
                <TextInput id="name" value={name} onChange={setName} />
                <SelectInput id="roomType" values={Object.values(RoomType)} value={roomType} onChange={setRoomType} />
                <PrimaryButton disabled={client.loading}>Save</PrimaryButton>
            </form>
        </ApiStateContext.Provider>
    )
}
```

- `except` lists the fields that show their own errors
- Validation is on the C# Request DTO. Don't repeat it in TypeScript

## Authentication

```tsx
import { ValidateAuth } from '@/lib/auth'

export default ValidateAuth(BookingsPage, { role: 'Employee' })
```

`ValidateAuth` redirects users who aren't signed in or don't have the role. Use `useAuth()` for `user`, `isAuthenticated` and `hasRole()`. This only controls what's displayed: the API also needs its own auth attribute.

## Verify

Run `npm run check` and `npm run test:run` in `MyApp.Client`, then [check the page in a browser](../new-ui/check-page.mjs) with the App running:

```bash
node .claude/skills/new-ui/check-page.mjs /bookings
```

It opens the page as each development user, reports errors and failed requests, and saves screenshots to look at, including dark mode and a small screen. See the top of the file for its options, like `--run` to click and type on the page.
