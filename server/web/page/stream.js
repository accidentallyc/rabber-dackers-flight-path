// Reads what the server streams: one JSON object on each line, handed over as soon as its line is complete.
export async function* events(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error((await response.text()).trim());
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let begun = []; // the pieces of a line that is not complete yet
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = value.split('\n');
    for (const end of lines.slice(0, -1)) {
      yield JSON.parse(begun.join('') + end);
      begun = [];
    }
    begun.push(lines.at(-1));
  }
}
