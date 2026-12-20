// A translated sentence with **bold** parts. Bold can't be cut into the JSX
// around t(): in the other language the bold words land somewhere else.
export function Rich({ text, bold, boldClass }) {
  return String(text).split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? <b key={i} style={bold} className={boldClass}>{part}</b> : part,
  );
}
