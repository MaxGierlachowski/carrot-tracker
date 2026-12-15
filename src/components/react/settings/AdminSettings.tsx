import MerchantBackfillPanel from "@/components/react/MerchantBackfillPanel";

import { DangerZone } from "./DangerZone";

interface AdminSettingsProps {
  trackerName: string;
}

/** Settings · Admin and data (owner only). */
export default function AdminSettings({ trackerName }: AdminSettingsProps) {
  return (
    <>
      <MerchantBackfillPanel />
      <DangerZone trackerName={trackerName} />
    </>
  );
}
