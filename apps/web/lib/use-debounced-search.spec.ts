import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { SEARCH_DEBOUNCE_MS, useDebouncedSearch } from "./use-debounced-search";

describe("useDebouncedSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function setup(initial = "") {
    const onSearch = vi.fn();
    const hook = renderHook(
      ({ value }) => useDebouncedSearch(value, onSearch),
      { initialProps: { value: initial } },
    );
    return { onSearch, ...hook };
  }

  it("o texto muda na hora, e a busca sai uma vez, depois da última tecla", () => {
    const { result, onSearch } = setup();

    act(() => result.current[1]("o"));
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    act(() => result.current[1]("orm"));
    expect(result.current[0]).toBe("orm");
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1));
    expect(onSearch).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith("orm");
  });

  it("não busca ao montar com um valor vindo da URL", () => {
    const { result, onSearch } = setup("zod");

    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(result.current[0]).toBe("zod");
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("acompanha a mudança de fora (Limpar filtros, Voltar), sem buscar de novo", () => {
    const { result, rerender, onSearch } = setup("zod");

    rerender({ value: "" });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));

    expect(result.current[0]).toBe("");
    expect(onSearch).not.toHaveBeenCalled();
  });
});
