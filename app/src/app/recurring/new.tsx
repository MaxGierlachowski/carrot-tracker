import { emptyDraft } from "@/lib/recurring/draft";

import { Page } from "~/components/Page";
import { SeriesForm } from "~/components/SeriesForm";

/** A new recurring series, as the web's "New series". */
export default function NewSeries() {
  return (
    <Page>
      <SeriesForm initial={emptyDraft()} />
    </Page>
  );
}
