import config from "../configs/site.config";
import { IFileTree } from "../types";
import { fileResolver, writeFile } from "../util/fileAccess";

export class FileTree implements IFileTree {
  public children: IFileTree[];

  constructor(
    public srcPath: string,
    public fileName: string,
    public fileExtension: string,
    public fileContents: string | null = null,
  ) {
    this.children = [];
    if (config.debug)
      console.log(`Creating FileTreeNode: '${srcPath}'.`);
  }

  getFileContents(): string {
    if (this.fileContents == null) {
      this.fileContents = this.resolve();
    }
    return this.fileContents;
  }

  printPath(depth = 0): void {
    console.log(`${depth}: ${this.srcPath}`);
    this.children.forEach(child => child.printPath(depth + 1));
  }

  resolve(): string {
    try {
      return fileResolver(this.srcPath);
    } catch (err) {
      console.warn(
        `File ${this.srcPath} cannot be resolved. Check source files.\n${err}.\n\n`,
      );
      return "FILE NOT FOUND.";
    }
  }

  fetchChildDependencies(): string[] {
    return [];
  }

  build(_outputPath: string): void {
    console.log(
      `build() method not initialized for file '${
        this.fileName + this.fileExtension
      }'...`,
    );
  }

  render(outputPath: string): void {
    const outputFile =
      outputPath + this.fileName + this.fileExtension;
    const cb = !config.debug
      ? undefined
      : () => {
          console.log(
            `${this.fileName} has been written to '${outputFile}'...`,
          );
        };
    writeFile(outputFile, this.getFileContents(), cb);
  }
}
