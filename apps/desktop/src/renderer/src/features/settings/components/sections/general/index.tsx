import { Button, Settings } from "@pond/ui";
import { UPDATES_ENABLED } from "@shared/build-flags";
import { requestUpdateCheck } from "@/features/settings/components/update-dialog/session";
import { useUpdateDialog } from "@/features/settings/components/update-dialog/use-update-dialog";
import { whatsNewDialog } from "@/shared/state/whats-new";

/** Explains why this build never updates itself; see `shared/build-flags.ts`. */
export function UpdatesOffRow() {
  return (
    <Settings.ItemDetails>
      <Settings.ItemTitle>Updates</Settings.ItemTitle>
      <Settings.ItemDescription>
        {UPDATES_ENABLED
          ? "Updates are on."
          : "Turned off in this build. It's a personal fork installed over the official Pond and unsigned, so an official update would replace it and remove the local fixes. Install a newer fork build by hand."}
      </Settings.ItemDescription>
    </Settings.ItemDetails>
  );
}

export function CheckNowRow() {
  const dialog = useUpdateDialog();
  const checking = dialog.open && dialog.view?.kind === "checking";

  return (
    <>
      <Settings.ItemDetails>
        <Settings.ItemTitle>Check for Updates</Settings.ItemTitle>
        <Settings.ItemDescription>
          Look for a newer build.
        </Settings.ItemDescription>
      </Settings.ItemDetails>
      <Settings.ItemControl>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => requestUpdateCheck()}
          disabled={checking}
          loading={checking}
        >
          Check Now
        </Button>
      </Settings.ItemControl>
    </>
  );
}

export function WhatsNewRow() {
  return (
    <>
      <Settings.ItemDetails>
        <Settings.ItemTitle>What's New</Settings.ItemTitle>
        <Settings.ItemDescription>
          Read the release notes for every version of Pond.
        </Settings.ItemDescription>
      </Settings.ItemDetails>
      <Settings.ItemControl>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => whatsNewDialog.open()}
        >
          Open
        </Button>
      </Settings.ItemControl>
    </>
  );
}
