'use strict';
import { startHarmonograph } from './components/harmonograph/background';

function main() {
  startHarmonograph();
}

window.addEventListener('DOMContentLoaded', main, {once: true});