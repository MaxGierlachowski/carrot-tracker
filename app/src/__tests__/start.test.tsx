import { act } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { Text } from "react-native";

import Layout from "~/app/_layout";
import Demo from "~/app/demo";
import { session } from "~/lib/session";

jest.mock("~/global.css", () => ({}));

const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };
const routes = {
  _layout: Layout,
  demo: Demo,
  "sign-in": page("Sign in page"),
  "(tabs)/index": page("Overview page"),
  "budgets/index": page("Budgets page"),
};

async function open(initialUrl: string) {
  await renderRouter(routes, { initialUrl });
  await act(async () => session.load());
}

beforeEach(async () => {
  await session.load();
  session.signOut();
  // The layout names every screen; the ones left out here are only a warning.
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

describe("Opening the app", () => {
  it("shows sign in, not the demo, to someone new", async () => {
    await open("/");
    expect(await screen.findByText("Sign in page")).toBeTruthy();
    expect(session.isDemo()).toBe(false);
  });

  it("starts the demo from its link", async () => {
    await open("/demo?screen=budgets");
    expect(await screen.findByText("Budgets page")).toBeTruthy();
    expect(session.isDemo()).toBe(true);
  });

  it("returns to sign in when the demo ends", async () => {
    session.startDemo();
    await open("/");
    expect(await screen.findByText("Overview page")).toBeTruthy();
    await act(async () => session.signOut());
    expect(await screen.findByText("Sign in page")).toBeTruthy();
    expect(session.isDemo()).toBe(false);
  });
});
