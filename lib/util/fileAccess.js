/* eslint-disable @typescript-eslint/no-var-requires */
const path = require('path');
const fs = require('fs');

const isDirectory = function(filePath) {
  return fs.lstatSync(filePath).isDirectory();
}

const getFileName = function(filePath, extension = undefined) {
  if(extension == null) {
    extension = getFileExtension(filePath);
  }
  return path.basename(filePath, extension);
}

const getFileExtension = function(filePath) {
  return path.extname(filePath);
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