import fs from "fs";
import path from "path";

export const isDirectory = (filePath: string): boolean => {
  return fs.lstatSync(filePath).isDirectory();
};

export const getFileName = (
  filePath: string,
  extension: string | null = null,
): string => {
  if (extension == null) {
    extension = getFileExtension(filePath);
  }
  return path.basename(filePath, extension);
};

export const getFileExtension = (filePath: string): string => {
  return path.extname(filePath);
};

export const getPaths = (filePath: string): string[] => {
  if (!isDirectory(filePath)) {
    throw new Error(
      `${filePath} is not a directory, cannot getPaths()`,
    );
  }
  return fs.readdirSync(filePath).map(f => path.join(filePath, f));
};

export const fileResolver = (file: string): string => {
  return fs.readFileSync(file, { encoding: "utf-8" });
};

export const writeFile = (
  currPath: string,
  fileContents: string,
  cb?: () => void,
): void => {
  const parentDirectoryPath = path.dirname(currPath);
  if (!fs.existsSync(parentDirectoryPath)) {
    fs.mkdirSync(parentDirectoryPath, { recursive: true });
  }
  fs.writeFileSync(currPath, fileContents, { encoding: "utf-8" });
  if (cb) cb();
};
