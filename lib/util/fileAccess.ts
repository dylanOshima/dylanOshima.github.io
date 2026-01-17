import fs from "fs";
import path from "path";

export const isDirectory = function (filePath: string) {
  return fs.lstatSync(filePath).isDirectory();
};

export const getFileName = function (filePath: string) {
  return path.basename(filePath);
};

export const getFileExtension = function (fileName: string) {
  const dotIndex = fileName.indexOf(".");
  if (dotIndex < 0)
    throw new Error(
      `There was an issue finding the extension for file: ${fileName}`,
    );
  return fileName.slice(dotIndex, fileName.length);
};

export const getPaths = function (filePath: string) {
  if (!isDirectory(filePath))
    throw new Error(`${filePath} is not a directory, cannot getPaths()`);
  return fs.readdirSync(filePath).map(f => path.join(filePath, f));
};

export const fileResolver = function fileResolverAsync(file: string) {
  return fs.readFileSync(file, { encoding: "utf-8" });
};
