---
name: servicestack-vue
description: Build Vue 3 UI that calls ServiceStack APIs with @servicestack/client and @servicestack/vue. Use when a page or component needs to load or save data, show API errors, render forms, inputs, data grids or CRUD screens, upload files, or check the signed in user.
---

# ServiceStack Vue UI

`AGENTS.md` has the rules for this project. Follow it where it differs from this skill.

All APIs are called with the generated Request DTOs. `AGENTS.md` has their location and how to update them. Never edit them by hand.

These examples use TypeScript in a `.vue` file. In `.mjs` components use the same code without the types, with the markup in `template` and the state returned from `setup()`.

## Look up components

If the project has a `node_modules/@servicestack/vue/docs` folder, it has the docs for the installed version. `README.md` lists every component and function with the page it's on, and each page has examples followed by every prop, event and slot. `AutoQuerySchema` is in `json-schema.md`. Otherwise use [docs.servicestack.net/vue](https://docs.servicestack.net/vue/). Read the page of a component before using more than what's shown here, instead of searching the library's compiled code.

## Choose the simplest option

| Need | Use |
|---|---|
| Full CRUD screen for a table | `<AutoQuerySchema type="Booking" />` |
| Form for any API | `<AutoForm type="Hello" @success="..." />` |
| Create form | `<AutoCreateForm type="CreateBooking" @done="..." @save="..." />` |
| Edit form, with delete | `<AutoEditForm v-model="booking" type="UpdateBooking" deleteType="DeleteBooking" @done="..." @save="..." />` |
| Custom form | Input components, below |
| Table of results | `<DataGrid :items="bookings" />` |

The components are registered globally, so don't need to be imported. `AutoQuerySchema` only shows what the signed in user can access. Customize columns with `selected-columns`, `visible-from`, `header-titles` and the `#field` and `#field-header` slots. It needs Vue Router, so use `AutoQueryGrid` in projects without it, which is similar but needs the metadata of every API.

Grids and Auto forms are generated from the API's metadata, so change labels, input types and validation on the C# DTOs.

```vue
<AutoQuerySchema type="Booking" selected-columns="id,name,roomType,cost" :visible-from="{ roomType: 'sm' }" />

<!-- Custom cells are given the row -->
<AutoQuerySchema type="Booking">
    <template #name="{ name }"><b>{{ name }}</b></template>
</AutoQuerySchema>

<!-- Run code after a row is saved or deleted -->
<AutoQuerySchema type="Booking" @save="(response, { operation }) => refresh()" @delete="row => refresh()" />

<!-- When a table has several APIs of the same kind, name the ones to use and give each grid its own id -->
<AutoQuerySchema id="MyLoans" apis="QueryMyLoans,CreateLoan,UpdateLoan,DeleteLoan" />

<!-- Keep the response of a normal API to show it -->
<AutoForm type="GetBookingTotals" @success="totals = $event" />
```

## Call APIs

Use the client from `useClient()`. Its `api`, `apiVoid` and `apiForm` methods **never throw**, so don't use `try/catch`. They return either a `response` or an `error`:

```vue
<template>
    <form @submit.prevent="onSubmit">
        <ErrorSummary except="name,roomType" />
        <TextInput id="name" v-model="request.name" />
        <SelectInput id="roomType" v-model="request.roomType" :values="Object.values(RoomType)" />
        <PrimaryButton :disabled="client.loading.value">Save</PrimaryButton>
    </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useClient } from '@servicestack/vue'
import { CreateBooking, RoomType } from '@/lib/dtos'

const emit = defineEmits<{ done: [id: string] }>()
const client = useClient()
const request = ref(new CreateBooking({ roomType: RoomType.Single, roomNumber: 1, cost: 100, bookingStartDate: new Date().toISOString() }))

async function onSubmit() {
    const api = await client.api(request.value)
    if (api.succeeded) emit('done', api.response!.id!)
}
</script>
```

- `useClient()` shares its loading and error state with the inputs in the component. Errors for a field are shown next to the input with the same `id`, and `ErrorSummary` shows the rest. `except` lists the fields that show their own errors
- Validation is on the C# Request DTO. Don't repeat it in the UI
- Use `apiVoid` for APIs that return nothing (`IReturnVoid`), like most Delete APIs
- Use `apiForm(new CreateContact(), new FormData(form))` with an empty Request DTO for file uploads
- Query APIs return `response.results`. `response.total` is 0 unless you send `include: 'total'`

To load data that updates when its props change:

```vue
<template>
    <ErrorSummary v-if="api.error" :status="api.error" />
    <b v-else>{{ api.response?.result ?? 'Loading...' }}</b>
</template>

<script setup lang="ts">
import { useClient } from '@servicestack/vue'
import { Hello } from '@/lib/dtos'

const props = defineProps<{ name: string }>()
const client = useClient()
const api = client.swrEffect(() => new Hello({ name: props.name }))
</script>
```

## Authentication

`useAuth()` has the signed in `user`, `isAuthenticated` and `hasRole()`. This only controls what's displayed: the API also needs its own auth attribute.

In projects with Vue Router, protect pages by adding their path to `guards` in `src/lib/gateway.ts`, like `Requires.role('/bookings', 'Employee')`. It applies to every path that starts with it, so `/loans` also protects `/loans-all`.

## Verify

Run the frontend checks in `AGENTS.md`, then view the page in the running App. If the project has the `new-ui` skill, use its script:

```bash
node .claude/skills/new-ui/check-page.mjs /bookings
```

It opens the page as each development user, reports errors and failed requests, and saves screenshots to look at, including dark mode and a small screen. See the top of the file for its options, like `--run` to click and type on the page.
