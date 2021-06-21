const {
  getFileExtension,
  getFileName,
} = require('../util/fileAccess');
const FileTree = require('../DataStructures/Tree');
const HTMLNode = require('../DataStructures/HTMLNode');
const config = require('../config.json');

const DEBUG = true;

function instantiateNode(path, depth, debug) {
  const fileName  = getFileName(path);
  const extension = getFileExtension(fileName);
  switch (extension) {
    case 'html':
      return new HTMLNode(path, fileName, depth, debug);
    default:
      return new FileTree(path, fileName, depth, debug);
  }
}

function buildTreeRec(path, parentNode, depSet) {
  // Build node
  let depTree = null;
  if(parentNode == null) {
    depTree = instantiateNode(path, depth=0, debug=DEBUG);
  } else {
    depTree = instantiateNode(path, depth=parentNode.depth+1, debug=parentNode.debug);
    parentNode.children.push(depTree);
  }
  // Recurse through child dependencies
  try {
    const childDeps = depTree.fetchChildDependencies();
    childDeps.map(childPath => {
      if(!depSet.has(childPath)) {
        depSet.add(childPath);
        buildTreeRec(childPath, depTree, depSet);
      }
    });
  } catch(err) {
    console.warn(`Unable to fetch children of ${path}...\n`, err, '\n');
  }
  return depTree;
}

function render(node, outputDir) {
  node.render(outputDir);
  node.children.map(child => render(child, outputDir));
}

function build(node, outputDir) {
  node.build(outputDir);
  node.children.map(child => build(child, outputDir));
}

function run(entryPoint) {
  // 1. Initialize FileTree
  console.log('\n****** INITIALIZING FILE TREE');
  const depSet = new Set([entryPoint]);
  const rootNode = buildTreeRec(entryPoint, null, depSet);
  // Debug
  if(DEBUG) {
    console.log('\nDependencies:\n', depSet, '\n');
    console.log('File Tree:\n');
    rootNode.printPath();
    console.log('\n');
  }

  // 2. Update fileContents
  console.log('\n****** BUILDING FILES');
  build(rootNode, config.outputDir);

  // 3. Render
  console.log('\n****** RENDERING FILES');
  render(rootNode, config.outputDir);
}

// Rendering
run(config.entryPoint);


// Find the dependencies

// Handle the dependencies
