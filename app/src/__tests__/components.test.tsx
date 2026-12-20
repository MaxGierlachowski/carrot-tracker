import { fireEvent, render, screen } from "@testing-library/react-native";

import { Amount } from "~/components/Amount";
import { SpendingBars } from "~/components/SpendingBars";
import { StatCard } from "~/components/StatCard";
import { TransactionItem } from "~/components/TransactionItem";
import { Segmented } from "~/components/ui/segmented";

import type { TransactionRow } from "@/lib/transactionQuery";

const row = {
  id: "t1",
  type: "expense",
  description: "EDEKA Hofmann",
  amount: 56.74,
  category: "food",
  date: "2026-12-14",
  accountName: "N26 Main",
  recurringId: null,
  merchant: null,
} as unknown as TransactionRow;

describe("shared components", () => {
  it("Amount signs an expense with a true minus and German format", async () => {
    await render(<Amount value={1234.5} kind="expense" />);
    expect(screen.getByText("\u22121.234,50\u00a0€")).toBeTruthy();
  });

  it("Amount marks income with a plus", async () => {
    await render(<Amount value={79.9} kind="income" />);
    expect(screen.getByText("+79,90\u00a0€")).toBeTruthy();
  });

  it("StatCard shows the label and the signed balance", async () => {
    await render(<StatCard label="Balance" value={-5} kind="neutral" variant="hero" />);
    expect(screen.getByText("Balance")).toBeTruthy();
    expect(screen.getByText("\u22125,00\u00a0€")).toBeTruthy();
  });

  it("TransactionItem opens on press and shows its sub line", async () => {
    const onPress = jest.fn();
    await render(<TransactionItem row={row} sub="🍕 Food & Dining · N26 Main" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText("🍕 Food & Dining · N26 Main")).toBeTruthy();
  });

  it("SpendingBars labels every bar with its amount", async () => {
    await render(
      <SpendingBars
        bars={[
          {
            key: "food",
            label: "Food & Dining",
            emoji: "🍕",
            amount: 777.16,
            color: "bg-chart-1",
            fill: 1,
          },
        ]}
      />,
    );
    expect(screen.getByLabelText("Food & Dining: 777,16\u00a0€")).toBeTruthy();
  });

  it("Segmented reports the picked option", async () => {
    const onChange = jest.fn();
    await render(
      <Segmented
        value="expense"
        options={[
          { value: "expense", label: "Expense" },
          { value: "income", label: "Income" },
        ]}
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByText("Income"));
    expect(onChange).toHaveBeenCalledWith("income");
  });
});
