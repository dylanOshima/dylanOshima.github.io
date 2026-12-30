const descriptions = [
  'I guess?', 'A tiny hunch', 'Leaning this way', 'A few clues', 'Fairly sure',
  'I’d bet on it', 'Pretty confident', 'Strong evidence', 'Almost certain',
  'Barely a doubt', 'Super obvious',
];

export function bindConfidence(input: HTMLInputElement, output: HTMLOutputElement) {
  let confidence: number | undefined;
  function select() {
    confidence = Number(input.value);
    output.textContent = confidence + '% · ' + descriptions[(confidence - 50) / 5];
    input.setAttribute('aria-valuetext', output.textContent);
  }
  input.oninput = select;
  // Selecting the initial value doesn't fire input.
  input.onclick = select;
  input.onkeydown = (event) => {
    if (['Home', 'ArrowLeft', 'ArrowDown', 'PageDown'].includes(event.key) && input.value === '50')
      select();
  };
  return () => confidence;
}
