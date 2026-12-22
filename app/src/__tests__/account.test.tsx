import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";

import Account from "~/app/settings/account";
import { session } from "~/lib/session";
import { type Handler, mockServer, wrap } from "~/testing";

const preview: Handler = () => ({
  body: { data: { deleted: ["Private"], kept: [{ name: "Home", newOwner: "Robin" }] } },
});

/** Taps the destructive button of the confirm alert, and dismisses others. */
const confirmAlerts = () =>
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((b) => b.style === "destructive")?.onPress?.();
  });

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com");
  session.applyCookies({ pb_auth: "tok" });
});

afterEach(() => jest.restoreAllMocks());

async function submit(password: string) {
  await render(wrap(<Account />));
  await screen.findByText(/Private is deleted/);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
  await fireEvent.press(screen.getAllByText("Delete account").at(-1)!);
}

describe("Deleting the account", () => {
  it("says what happens, sends the password and signs out", async () => {
    confirmAlerts();
    const calls = mockServer({
      "GET /api/account/deletion": preview,
      "POST /api/account/deletion": () => ({ body: { success: true } }),
    });
    await submit("secret");
    expect(screen.getByText(/Robin becomes the owner/)).toBeTruthy();
    await waitFor(() => expect(session.isSignedIn()).toBe(false));
    const post = calls.find((c) => c.init.method === "POST");
    expect(JSON.parse(String(post?.init.body))).toEqual({ password: "secret" });
  });

  it("stays signed in when the password is wrong", async () => {
    const alert = confirmAlerts();
    mockServer({
      "GET /api/account/deletion": preview,
      "POST /api/account/deletion": () => ({
        status: 400,
        body: { error: "That password is not right.", code: "invalid_credentials" },
      }),
    });
    await submit("wrong");
    await waitFor(() =>
      expect(alert).toHaveBeenLastCalledWith("Something went wrong", "That password is not right."),
    );
    expect(session.isSignedIn()).toBe(true);
  });
});
