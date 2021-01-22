/* eslint-disable @typescript-eslint/no-var-requires */
const path = require('path');
const fs = require('fs');

/**
 * A recursive function that looks for files that match a given filter.
 * Goes through subdirectories.
 * 
 * @param {string} startPath 
 * @param {RegExp} filter 
 * @returns {string[]} the file paths that match the target filter, where 
 * the first item is the fileName and the second the filePath.
 */
const fetchHBSFiles = function(startPath, filter) {
  if (!fs.existsSync(startPath)){
    console.log("(`html_build` error) No directory at starting path: ", startPath);
    return [];
  }

  const files = fs.readdirSync(startPath);
  const matchedFiles = [];
  for(const file of files){
    const filePath = path.join(startPath, file);
    const stat = fs.lstatSync(filePath);
    if (stat.isDirectory()){
      fetchHBSFiles(filePath, filter)
      matchedFiles.push(...fetchHBSFiles(filePath, filter));
    } else if (filter.test(file)) {
      console.log('-- found: ', file);
      matchedFiles.push([file.slice(0, file.length - 4), filePath]);
    } 
  }
  return matchedFiles;
}

const isDirectory = function(filePath) {
  return fs.lstatSync(filePath).isDirectory();
}

const getFileName = function(filePath) {
  return path.basename(filePath);
}

const getFileExtension = function(fileName) {
  const dotIndex = fileName.indexOf('.');
  if(dotIndex < 0) throw new Error(`There was an issue finding the extension for file: ${fileName}`);
  return fileName.slice(dotIndex, fileName.length);
}

const getPaths = function(filePath) {
  if(!isDirectory(filePath)) throw new Error(`${filePath} is not a directory, cannot getPaths()`);
  return fs.readdirSync(filePath).map((f) => path.join(filePath, f));
}

/**
 * Gets src of a given array of files.
 * 
 * @argument {string[]} files an array of files
 * @returns {string[]}
 */
const filesResolver = function fileResolverAsync(files) {
  return files.map(file => {
    if (file.length < 2) throw new Error(`Length of parsed file is less than 2: ${file}`);
    else if (file[1] == null) throw new Error(`File[1] is null`);
    return fs.readFileSync(file[1], {encoding: 'utf-8'})
  });
}

const fileResolver = function fileResolverAsync(file) {
  return fs.readFileSync(file, {encoding: 'utf-8'});
}

module.exports ={
  fileResolver,
  getPaths,
  getFileExtension,
  getFileName,
  isDirectory,
};