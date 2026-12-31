import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Brand } from "./brand";

describe("Brand", () => {
  it("mostra a marca e o nome do app", () => {
    render(<Brand />);

    expect(screen.getByText("D")).not.toBeNull();
    expect(screen.getByText("devlib.dev")).not.toBeNull();
  });
});
