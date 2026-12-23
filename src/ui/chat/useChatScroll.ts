/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La lista del chat, con lo que decide por dónde se lee (chatScroll.ts). */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { distanceToBottomPx, lastQuestionIndex } from "../ChatScreen.pure";
import { ChatScroll } from "./chatScroll";

type Row = { id: string; role: string };

export function useChatScroll<M extends Row>(messagesRef: RefObject<readonly M[]>) {
  const listRef = useRef<FlatList<M> | null>(null);
  const unmeasured = useRef(false);
  const scroll = useMemo(
    () =>
      new ChatScroll({
        list: {
          toRow: (index) => {
            unmeasured.current = false;
            try {
              listRef.current?.scrollToIndex({ index, viewOffset: 8, animated: false });
            } catch {
              return false; // la lista acaba de cambiar (chat nuevo) y ya no tiene esa fila
            }
            return listRef.current !== null && !unmeasured.current;
          },
          // Un cuadro después: en Android el alto que se acaba de avisar puede ser
          // todavía el de antes, y el final de la respuesta quedaba cortado.
          toEnd: (animated) => {
            requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated }));
          },
          toOffset: (offset) => listRef.current?.scrollToOffset({ offset, animated: false }),
        },
        empty: () => messagesRef.current.length === 0,
        lastQuestion: () => {
          const index = lastQuestionIndex(messagesRef.current);
          return index < 0 ? null : { id: messagesRef.current[index].id, index };
        },
        wait: (ms, run) => {
          const timer = setTimeout(run, ms);
          return () => clearTimeout(timer);
        },
      }),
    [messagesRef],
  );
  useEffect(() => () => scroll.dispose(), [scroll]);

  // 0.1.108: el botón de ir al final sale con la misma cuenta que decide si se
  // sigue lo último; el estado solo cambia al cruzar el umbral.
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const attach = useCallback(
    (list: FlatList<M> | null) => {
      const fresh = list !== null && listRef.current === null;
      listRef.current = list;
      if (fresh) scroll.mounted();
    },
    [scroll],
  );
  const showButton = useCallback(() => setAwayFromBottom(scroll.mode !== "end" && scroll.away), [scroll]);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const below = distanceToBottomPx({ contentOffsetY: contentOffset.y, contentHeight: contentSize.height, layoutHeight: layoutMeasurement.height });
      scroll.moved(contentOffset.y, below, contentSize.height);
      showButton();
    },
    [scroll, showButton],
  );
  const goToBottom = useCallback(() => {
    scroll.goToEnd();
    setAwayFromBottom(false);
  }, [scroll]);
  return {
    scroll,
    awayFromBottom,
    goToBottom,
    /** Lo que la lista necesita, en una pieza; el alto de la lista lo avisa la pantalla, con `scroll.resized`. */
    listProps: (animated: boolean) => ({
      ref: attach,
      // Sin espaciar los avisos (`scrollEventThrottle`): Android tira los que caen dentro del
      // plazo, también el último, y no se sabría dónde se quedó la lista.
      onScroll,
      onScrollEndDrag: onScroll,
      onMomentumScrollEnd: onScroll,
      onScrollBeginDrag: () => scroll.grabbed(),
      onScrollToIndexFailed: () => {
        unmeasured.current = true;
      },
      onContentSizeChange: (_width: number, height: number) => {
        scroll.grew(height, animated);
        // Una respuesta larga que empieza arriba no mueve la lista: el botón sale igual.
        showButton();
      },
    }),
  };
}
