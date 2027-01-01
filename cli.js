import { split } from './bill.js';

const [total, people] = process.argv.slice(2).map(Number);

split(total, people).forEach((share, i) => {
  console.log(`Person ${i + 1} pays $${share.toFixed(2)}`);
});
