// Three.js Editor r174 · MIT · Copyright © 2010-2025 three.js authors
// Embedded subset and changes documented in vendor/README.md.
import { Command } from '../Command.js';

class SetRotationCommand extends Command {

	/**
	 * @param {Editor} editor
	 * @param {THREE.Object3D|null} object
	 * @param {THREE.Euler|null} newRotation
	 * @param {THREE.Euler|null} optionalOldRotation
	 * @constructor
	 */
	constructor( editor, object = null, newRotation = null, optionalOldRotation = null ) {

		super( editor );

		this.type = 'SetRotationCommand';
		this.name = editor.strings.getKey( 'command/SetRotation' );
		this.updatable = true;

		this.object = object;

		if ( object !== null && newRotation !== null ) {

			this.oldRotation = object.rotation.clone();
			this.newRotation = newRotation.clone();

		}

		if ( optionalOldRotation !== null ) {

			this.oldRotation = optionalOldRotation.clone();

		}

	}

	execute() {

		this.object.rotation.copy( this.newRotation );
		this.object.updateMatrixWorld( true );
		this.editor.signals.objectChanged.dispatch( this.object );

	}

	undo() {

		this.object.rotation.copy( this.oldRotation );
		this.object.updateMatrixWorld( true );
		this.editor.signals.objectChanged.dispatch( this.object );

	}

	update( command ) {

		this.newRotation.copy( command.newRotation );

	}

}

export { SetRotationCommand };
