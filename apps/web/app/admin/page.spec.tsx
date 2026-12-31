import { describe, expect, it, vi } from "vitest";
import { redirect } from "next/navigation";
import AdminPage from "./page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

describe("AdminPage", () => {
  it("leva pra lista de artigos", () => {
    AdminPage();

    expect(redirect).toHaveBeenCalledWith("/admin/articles");
  });
});
