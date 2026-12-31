import { beforeEach, describe, expect, it } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useHasSession } from "./use-has-session";
import { clearTokens, saveTokens } from "./auth-storage";

describe("useHasSession", () => {
  beforeEach(() => {
    clearTokens();
  });

  it("retorna false quando não há access token", async () => {
    const { result } = renderHook(() => useHasSession());

    await waitFor(() => {
      expect(result.current).toBe(false);
    });
  });

  it("começa em null (ainda não sabe) e nunca passa por false quando há access token", async () => {
    saveTokens({ accessToken: "access-token", refreshToken: "refresh-token" });
    const values: (boolean | null)[] = [];

    const { result } = renderHook(() => {
      const hasSession = useHasSession();
      values.push(hasSession);
      return hasSession;
    });

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
    // false antes de true faria a landing piscar pra quem está logado
    expect(values[0]).toBeNull();
    expect(values).not.toContain(false);
  });
});
