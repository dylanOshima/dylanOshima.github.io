import edition from '../dist/lab/writer-detector/edition.json';
import fiction from '../dist/lab/writer-detector/fiction.json';
import { createVotes } from './app.mjs';
export default createVotes(edition, fiction);
