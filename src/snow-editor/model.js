import { Euler, Group, MathUtils, Vector3 } from 'three';
import { parseLevel } from '../snow/levels.js';
import { Editor } from './vendor/Editor.js';
import { AddObjectCommand } from './vendor/commands/AddObjectCommand.js';
import { RemoveObjectCommand } from './vendor/commands/RemoveObjectCommand.js';
import { SetPositionCommand } from './vendor/commands/SetPositionCommand.js';
import { SetRotationCommand } from './vendor/commands/SetRotationCommand.js';
import { SetValueCommand } from './vendor/commands/SetValueCommand.js';
import { MultiCmdsCommand } from './vendor/commands/MultiCmdsCommand.js';

// The embedded Editor has no global signals, browser preferences or storage.
// Keep its configuration and selection private to this document.
class Signal {
  active = true;
  listeners = new Set();
  add(fn) { this.listeners.add(fn); }
  dispatch(...args) {
    if (this.active) for (const listener of this.listeners) listener(...args);
  }
}
const labels = {
  'command/AddObject':'添加', 'command/RemoveObject':'删除',
  'command/SetPosition':'移动', 'command/SetRotation':'旋转',
  'command/SetValue':'编辑', 'command/MultiCmds':'调整摆件'
};

// Logical instances are real Three.js objects, without meshes. The shared
// snow stage owns the models, lights, animation and GPU resource lifetime.
function instance({id,kind,x,y,angle}) {
  const node = new Group();
  node.name = id;
  node.userData.kind = kind;
  node.position.set(x,0,y);
  node.rotation.y = -MathUtils.degToRad(angle);
  return node;
}

function describe(node) {
  return {
    id:node.name,
    kind:node.userData.kind,
    x:node.position.x,
    y:node.position.z,
    // Match the four-decimal level format after converting radians.
    angle:Number(MathUtils.radToDeg(-node.rotation.y).toFixed(4))
  };
}

export function createEditor(level) {
  const {items,...meta} = parseLevel(level);
  const preferences = new Map();
  const editor = new Editor({
    Signal,
    config:{ setKey:(key,value)=>preferences.set(key,value) },
    strings:{ getKey:key=>labels[key] ?? key }
  });
  const {scene,history} = editor;
  scene.userData = meta;
  for (const item of items) editor.addObject(instance(item));

  const find = id=>scene.children.find(node=>node.name===id);
  const snapshot = ()=>({...scene.userData,items:scene.children.map(describe)});

  return {
    get level() { return snapshot(); },
    get selected() { return editor.selected?.name ?? null; },
    get canUndo() { return history.undos.length>0; },
    get canRedo() { return history.redos.length>0; },
    select(id) { editor.select(find(id) ?? null); },
    undo() { editor.undo(); },
    redo() { editor.redo(); },

    add(item) {
      const draft = snapshot();
      draft.items.push(item);
      const checked = parseLevel(draft).items.at(-1);
      editor.execute(new AddObjectCommand(editor,instance(checked)));
    },

    remove(id) {
      const node = find(id);
      if (node) editor.execute(new RemoveObjectCommand(editor,node));
    },

    update(id,patch) {
      const node = find(id);
      if (!node) return;
      const draft = snapshot();
      const index = scene.children.indexOf(node);
      const before = draft.items[index];
      const {x=before.x,y=before.y,angle=before.angle} = patch;
      draft.items[index] = {...before,x,y,angle};
      const next = parseLevel(draft).items[index];
      const commands = [];
      if (next.x!==before.x || next.y!==before.y)
        commands.push(new SetPositionCommand(editor,node,new Vector3(next.x,0,next.y)));
      if (next.angle!==before.angle)
        commands.push(new SetRotationCommand(editor,node,new Euler(0,-MathUtils.degToRad(next.angle),0)));
      // One release = one undo, even for two moves inside Editor's 500 ms
      // coalescing window. A click without movement preserves redo history.
      if (commands.length) editor.execute(new MultiCmdsCommand(editor,commands));
    },

    meta({title=scene.userData.title,theme=scene.userData.theme}) {
      const checked = parseLevel({...snapshot(),title,theme});
      if (checked.title===scene.userData.title && checked.theme===scene.userData.theme) return;
      const next = {...scene.userData,title:checked.title,theme:checked.theme};
      const cmd = new SetValueCommand(editor,scene,'userData',next);
      cmd.updatable = false;
      editor.execute(cmd);
    }
  };
}
