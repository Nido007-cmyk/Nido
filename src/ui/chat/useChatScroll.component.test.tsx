/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// La lista de verdad de React Native con el gancho puesto: cada aviso llega a su sitio.
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useRef } from "react";
import { FlatList, Text, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useChatScroll } from "./useChatScroll";

type Row = { id: string; role: string };
let api: ReturnType<typeof useChatScroll<Row>>;
const jumps: string[] = [];

function Chat({ rows, open = true }: { rows: Row[]; open?: boolean }) {
  const ref = useRef<readonly Row[]>(rows);
  ref.current = rows;
  api = useChatScroll<Row>(ref);
  return (
    <View>
      {open && (
        <FlatList
          testID="list"
          data={rows}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => <Text>{item.id}</Text>}
          {...api.listProps(false)}
          onLayout={(e) => api.scroll.resized(e.nativeEvent.layout.height, false)}
        />
      )}
      <Text testID="button">{String(api.awayFromBottom)}</Text>
    </View>
  );
}

const event = (y: number, height: number) => ({
  nativeEvent: { contentOffset: { x: 0, y }, contentSize: { width: 400, height }, layoutMeasurement: { width: 400, height: 800 } },
});

beforeEach(() => {
  jest.useFakeTimers();
  jumps.length = 0;
  jest.spyOn(FlatList.prototype, "scrollToIndex").mockImplementation(({ index }) => void jumps.push(`fila ${index}`));
  jest.spyOn(FlatList.prototype, "scrollToEnd").mockImplementation(() => void jumps.push("final"));
  jest.spyOn(FlatList.prototype, "scrollToOffset").mockImplementation(({ offset }) => void jumps.push(`a ${offset}`));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("useChatScroll", () => {
  it("al preguntar va a la pregunta nueva, y el botón de ir al final sale aunque la lista no se mueva", async () => {
    const old: Row[] = [{ id: "q1", role: "user" }, { id: "a1", role: "assistant" }];
    const view = await render(<Chat rows={old} />);
    await act(async () => api.scroll.asked());
    await view.rerender(<Chat rows={[...old, { id: "q2", role: "user" }, { id: "a2", role: "assistant" }]} />);
    await act(async () => fireEvent(screen.getByTestId("list"), "layout", { nativeEvent: { layout: { height: 800 } } }));
    await act(async () => fireEvent(screen.getByTestId("list"), "contentSizeChange", 400, 3000));
    expect(jumps.at(-1)).toBe("fila 2");
    expect(screen.getByTestId("button").props.children).toBe("true");
  });

  it("un chat nuevo no enseña el botón de ir al final", async () => {
    const view = await render(<Chat rows={[{ id: "q1", role: "user" }, { id: "a1", role: "assistant" }]} />);
    await act(async () => fireEvent(screen.getByTestId("list"), "layout", { nativeEvent: { layout: { height: 800 } } }));
    await act(async () => fireEvent(screen.getByTestId("list"), "scrollBeginDrag", event(0, 5000)));
    await act(async () => fireEvent.scroll(screen.getByTestId("list"), event(1300, 5000)));
    expect(screen.getByTestId("button").props.children).toBe("true");
    await view.rerender(<Chat rows={[]} />);
    await act(async () => fireEvent(screen.getByTestId("list"), "contentSizeChange", 400, 700));
    expect(screen.getByTestId("button").props.children).toBe("false");
  });

  it("al volver a la pestaña, la lista nueva se pone donde estaba", async () => {
    const rows: Row[] = [{ id: "q1", role: "user" }, { id: "a1", role: "assistant" }];
    const view = await render(<Chat rows={rows} />);
    await act(async () => fireEvent(screen.getByTestId("list"), "layout", { nativeEvent: { layout: { height: 800 } } }));
    await act(async () => fireEvent(screen.getByTestId("list"), "scrollBeginDrag", event(0, 5000)));
    await act(async () => fireEvent.scroll(screen.getByTestId("list"), event(1300, 5000)));
    await view.rerender(<Chat rows={rows} open={false} />);
    await view.rerender(<Chat rows={rows} />);
    jumps.length = 0;
    await act(async () => fireEvent(screen.getByTestId("list"), "layout", { nativeEvent: { layout: { height: 800 } } }));
    await act(async () => fireEvent(screen.getByTestId("list"), "contentSizeChange", 400, 5000));
    expect(jumps).toEqual(["a 1300"]);
  });
});
