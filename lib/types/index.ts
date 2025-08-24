export interface IFileTree {
  srcPath: string;
  fileName: string;
  fileExtension: string;
  fileContents: string | null;
  children: IFileTree[];
  getFileContents(): string;
  printPath(depth?: number): void;
  resolve(): string;
  fetchChildDependencies(): string[];
  build(outputPath: string): void;
  render(outputPath: string): void;
}

export interface IConfig {
  debug: boolean;
  entryPoint: string;
  outputDir: string;
  // Add other config properties as needed
}

export type FileExtension =
  | ".js"
  | ".ts"
  | ".tsx"
  | ".html"
  | ".hbs"
  | ".md";
