/* eslint-disable @typescript-eslint/no-var-requires */
const path = require('path');
const fs = require('fs');

const isDirectory = function(filePath) {
  return fs.lstatSync(filePath).isDirectory();
}

const getFileName = function(filePath) {
  return path.basename(filePath);
}

const getFileExtension = function(fileName) {
  const dotIndex = fileName.indexOf('.');
  if(dotIndex < 0) throw new Error(`There was an issue finding the extension for file: ${fileName}`);
  return fileName.slice(dotIndex+1, fileName.length);
}

const getPaths = function(filePath) {
  if(!isDirectory(filePath)) throw new Error(`${filePath} is not a directory, cannot getPaths()`);
  return fs.readdirSync(filePath).map((f) => path.join(filePath, f));
}

const fileResolver = function fileResolverAsync(file) {
  return fs.readFileSync(file, {encoding: 'utf-8'});
}

function writeFile(path, fileContents, cb) {
  fs.writeFileSync(path, fileContents, cb);
}

module.exports ={
  fileResolver,
  getPaths,
  getFileExtension,
  getFileName,
  isDirectory,
  writeFile,
};