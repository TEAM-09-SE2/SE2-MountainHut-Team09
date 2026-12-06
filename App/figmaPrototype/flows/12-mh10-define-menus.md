# 12 - MH-10 Define menus

Design task: **MH-182**. Actors: employees and the warden.

## Screens and flow

1. From the schedule or the day's service, staff open the menu of a slot, identified by its date and time.
2. In the [editor](../exports/screens/FirstDesignPrototype/29-DefinisciMenu.svg) they write the text and check the preview. Bold, italic, lists and sub-items follow the supported Markdown formatting; the preview never interprets HTML.
3. Alternatively, they open the [previous menus](../exports/screens/FirstDesignPrototype/34-MenuPrecedenti.svg), choose one and return to the editor with an editable copy. The original and the other slots do not change.
4. **Save menu** saves only the selected slot. **Cancel** discards the changes, asking for confirmation when there are unsaved changes. **Remove menu** asks for an explicit confirmation and leaves the slot without a menu.
5. A successful save shows a confirmation message. The public view is described in [MH-11](./13-mh11-view-meal-details.md).

## States

- No menu for the slot: an empty editor and a note that the menu is not available yet. No previous menus: an empty state and a way back to the editor.
- The length and the 5,000-character limit are shown; a validation error keeps the text. A network error must never suggest that the menu was saved.
- A slot is read-only from its start time. If it starts while staff are editing, the page explains why the menu was not saved and keeps the text.
- Replacing unsaved changes with a previous menu asks for confirmation first. Choosing a menu never saves it automatically.
- The preview and the controls are keyboard accessible; on small screens the preview follows the editor.

The format and the limits are defined in the [MH-10 API contract](../../../documentation/api.md#mh-10--define-menus). The flow is implemented on the Menus page (`/staff/menus`); its behavior is described in the [MH-10 story guide](../../../documentation/stories_detail/MH-10-define-menus.md).
