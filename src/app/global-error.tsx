"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          fontFamily: "system-ui, sans-serif",
          background: "#eff1f3",
          color: "#1c1917",
        }}
      >
        <title>Something went wrong · i</title>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 500 }}>
          Something went wrong
        </h1>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            height: 44,
            padding: "0 20px",
            border: 0,
            borderRadius: 999,
            background: "#1c1917",
            color: "#faf9f6",
            fontSize: 15,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
