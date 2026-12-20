import { fireEvent, render, screen } from "@testing-library/react-native";

import { FilterBar } from "~/components/FilterBar";
import { resetFilters, setFilters } from "~/lib/filters";
import { mockServer, wrap } from "~/testing";

const accounts = [
  { id: "acc1", name: "N26 Main" },
  { id: "acc2", name: "Savings" },
];

beforeEach(() => {
  resetFilters();
  setFilters({ startDate: "2026-12-01", endDate: "2026-12-31" });
  mockServer({ "GET /api/accounts": () => ({ body: accounts }) });
});

describe("FilterBar", () => {
  it("steps to the previous month", async () => {
    await render(wrap(<FilterBar />));
    expect(screen.getByLabelText("Period: December 2026. Change")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Previous period"));
    expect(screen.getByLabelText("Period: November 2026. Change")).toBeTruthy();
  });

  it("picks a preset and all time", async () => {
    await render(wrap(<FilterBar />));
    await fireEvent.press(screen.getByLabelText("Period: December 2026. Change"));
    await fireEvent.press(screen.getByText("All time"));
    expect(screen.getByLabelText("Period: All time. Change")).toBeTruthy();
  });

  it("switches the account", async () => {
    await render(wrap(<FilterBar />));
    await fireEvent.press(await screen.findByLabelText("Account: All accounts. Change"));
    await fireEvent.press(screen.getByText("Savings"));
    expect(screen.getByLabelText("Account: Savings. Change")).toBeTruthy();
  });
});
