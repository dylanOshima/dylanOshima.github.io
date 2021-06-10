'use strict';
import { startHarmonograph } from './components/background';
// Importing CSS so it gets added to html files
// TODO: Make this so it reads css from the actual html page
import '../styles.css';

const LOCATION = 'the United Kingdom';
const GREETINGS = ['Mabuhay', 'ようこそ', 'Bonjour', 'Welcome'];

/**
 * Adds dynamic information to the welcome blurb.
 */
function initializeWelcomeBlurb() {
  // Update age
  const age = (new Date()).getFullYear() - 1998;
  const ageEl = document.getElementById('curr-age');
  if (ageEl != null ) ageEl.textContent = age.toString();
  // Update location
  const locEl = document.getElementById('curr-loc');
  if (locEl != null ) locEl.textContent = LOCATION;
  // Update greeting
  const welcomeEl = document.getElementById('welcome-msg');
  if (welcomeEl != null ) {
    const ind = Math.round((GREETINGS.length - 1) * Math.random());
    const greeting = GREETINGS[ind];
    if (greeting != null) welcomeEl.textContent = greeting;
  }
}

function main() {
  // console.log('home!');
  initializeWelcomeBlurb();
  startHarmonograph();
}

window.addEventListener('DOMContentLoaded', main, {once: true});