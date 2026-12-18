// Three.js Editor r174 · MIT · Copyright © 2010-2025 three.js authors
// Embedded subset and changes documented in vendor/README.md.
import { Command } from '../Command.js';

class RemoveObjectCommand extends Command {

	/**
	 * @param {Editor} editor
	 * @param {THREE.Object3D|null} [object=null]
	 * @constructor
	 */
	constructor( editor, object = null ) {

		super( editor );

		this.type = 'RemoveObjectCommand';

		this.object = object;
		this.parent = ( object !== null ) ? object.parent : null;

		if ( this.parent !== null ) {

			this.index = this.parent.children.indexOf( this.object );

		}

		if ( object !== null ) {

			this.name = editor.strings.getKey( 'command/RemoveObject' ) + ': ' + object.name;

		}

	}

	execute() {

		this.editor.removeObject( this.object );
		this.editor.deselect();

	}

	undo() {

		this.editor.addObject( this.object, this.parent, this.index );
		this.editor.select( this.object );

	}

}

export { RemoveObjectCommand };
