# Network Explorer: Watch tab

Add a Watch tab to the right pane alongside Inspector. It covers the whole canvas, regardless of which item is selected. Activity stays in the bottom dock.

## Managing watches

Place an **Add watch** eyedropper in the Watch tab header. Activate it, then click a device, application, or connection on the canvas to add its watch. Ctrl-click adds the target and keeps the eyedropper active for another pick. A plain click adds the final target and exits. Escape exits without undoing watches already added. Keep the Watch tab visible throughout.

While the eyedropper is active, its clicks take precedence over normal canvas actions. Outside that mode, existing Ctrl-click shortcuts stay unchanged.

Include configured device, application, and connection watches. A watch appears when it is first enabled. An item that has never had a watch should not appear.

| Action | Result |
| --- | --- |
| Disable | Stop future pauses. Keep the row and its selected categories so the watch can be enabled again. |
| Enable | Resume pauses using the saved settings. |
| Modify | Edit the selected watch using the existing Watch controls. Keep its enabled or disabled state unless the user changes it. |
| Delete | Remove the watch and its settings, leaving the device, application, or connection intact. |

## Proposed behavior

For a new target, enable its standard All preset (All frames for a connection). Picking a configured target should reuse its row rather than create a duplicate. If disabled, re-enable it with its previous categories; if already enabled, leave its settings unchanged.

Use a compact Inspector | Watch tab strip above the existing Inspector header. Only one view occupies the pane at a time, so the canvas keeps its width. Inspector opens by default and retains the selected item's title and eye dropdown. Switching tabs preserves the selection.

In Watch, use two lines per row: the target name above the category summary. Keep the enable switch visible and put Edit and Delete in a small actions menu. A long name can wrap instead of widening the pane. While Watch is open, selecting another canvas item can update the Inspector selection without switching tabs.

Show one compact row per watched target: its icon and name, what it watches, and its controls. Identify connections by both endpoints. Keep the tab, canvas markers, inspector menus, and Watch dialog in sync. Save configured watches, including disabled ones, with the network.

For example, disabling a router's routing-only watch should leave its routing selection visible. Re-enabling it should not turn on ARP pauses. Deleting it should remove the row without changing the router.

## Open question

Should the tab also provide a single control to temporarily pause all watches and later restore each watch's previous state?
