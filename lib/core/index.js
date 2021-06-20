const FileTree = require('../DataStructures/Tree');
const config = require('../config.json');

// FIX: NOTE DOESN'T BUILD TREE, NEED TO DO THIS RECURSIVELY
function buildTreeRec(path, parentNode, depSet) {
  // Build node
  let depTree = null;
  if(parentNode == null) {
    depTree = new FileTree(path, depth=0, debug=true);
  } else {
    depTree = new FileTree(path, depth=parentNode.depth+1, debug=parentNode.debug);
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

function buildDependencyTree(entryPoint) {
  const depSet = new Set([entryPoint]);
  const rootNode = buildTreeRec(entryPoint, null, depSet);
  // Debug
  console.log(depSet);
  rootNode.printPath();
}

// Rendering
buildDependencyTree(config.entryPoint);

// Find the dependencies

// Handle the dependencies
