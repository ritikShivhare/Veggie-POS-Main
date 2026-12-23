import React, { useState } from "react";

export default function DishImage({ value, name }: { value?: string; name: string }) {
  const [failed, setFailed] = useState("");
  const text = value?.trim() ?? "";
  // Older entries can contain a default emoji immediately before the photo URL.
  const src = text.match(/https?:\/\/\S+|^\/\S+/i)?.[0];
  const emoji = text.match(/^\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/u)?.[0];

  if (!src || failed === src) return <span>{emoji || "🍲"}</span>;

  return (
    <img
      src={src}
      alt={name}
      className="w-full h-full object-cover"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
    />
  );
}
