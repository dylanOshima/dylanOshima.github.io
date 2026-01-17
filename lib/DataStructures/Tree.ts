import {
  fileResolver,
  getFileExtension,
  getFileName,
  getPaths,
  isDirectory,
} from "../util/fileAccess";

type Node = {
  path: string;
  fileName: string;
  extension?: string;
  isDirectory: boolean;
  children?: Array<FileTree>;
};

export default class FileTree {
  depth: number;
  node: Node;

  /**
   *
   * @param {string} rootPath the root to start building from.
   * @param {number} depth
   * @param {boolean} debug
   */
  constructor(rootPath: string, depth: number = 0, debug: boolean = false) {
    this.depth = depth;
    if (debug) console.log(`Building '${rootPath}'...`);
    if (isDirectory(rootPath)) {
      const fileName = getFileName(rootPath);
      const childPaths = getPaths(rootPath);
      const children = childPaths.map(
        path => new FileTree(path, depth + 1, debug),
      );
      this.node = {
        path: rootPath,
        fileName,
        children,
        isDirectory: true,
      };
    } else {
      const fileName = getFileName(rootPath);
      const extension = getFileExtension(fileName);
      const extIndex = fileName.indexOf(extension);
      this.node = {
        path: rootPath,
        fileName: fileName.slice(0, extIndex),
        extension,
        isDirectory: false,
      };
    }
  }

  printPath() {
    console.log(`${this.depth}: ${this.node.fileName} ${
      !this.node.isDirectory ? this.node.extension : "/"
    }
      \t${this.node.path}`);
    if (this.node.isDirectory) {
      for (const child of this.node?.children ?? []) child.printPath();
    }
  }

  find(filter: RegExp): FileTree[] {
    if (filter.test(this.node.fileName)) return [this];
    if (!this.node.isDirectory && this.node?.extension != null) {
      return filter.test(this.node.extension) ? [this] : [];
    }

    const files = this.node?.children?.map(child => child.find(filter)) ?? [];
    return files.reduce((prev, curr) => [...prev, ...curr]);
  }

  resolve() {
    return fileResolver(this.node.path);
  }
}
