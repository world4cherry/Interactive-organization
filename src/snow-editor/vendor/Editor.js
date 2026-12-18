// Three.js Editor r174 · MIT · Copyright © 2010-2025 three.js authors
// Embedded subset and changes documented in vendor/README.md.
import * as THREE from 'three';

import { History as _History } from './History.js';
import { Selector } from './Selector.js';

function Editor( { Signal, config, strings } ) {

	this.signals = {

		sceneGraphChanged: new Signal(),
		objectSelected: new Signal(),
		objectAdded: new Signal(),
		objectChanged: new Signal(),
		objectRemoved: new Signal(),
		historyChanged: new Signal(),
		intersectionsDetected: new Signal()

	};

	this.config = config;
	this.strings = strings;
	this.history = new _History( this );
	this.selector = new Selector( this );
	this.scene = new THREE.Scene();
	this.scene.name = 'Scene';

	this.sceneHelpers = new THREE.Scene();
	this.selected = null;

}

Editor.prototype = {

	addObject: function ( object, parent, index ) {

		if ( parent === undefined ) {

			this.scene.add( object );

		} else {

			parent.children.splice( index, 0, object );
			object.parent = parent;

		}

		this.signals.objectAdded.dispatch( object );
		this.signals.sceneGraphChanged.dispatch();

	},

	removeObject: function ( object ) {

		if ( object.parent === null ) return; // avoid deleting the camera or scene

		object.parent.remove( object );

		this.signals.objectRemoved.dispatch( object );
		this.signals.sceneGraphChanged.dispatch();

	},

	select: function ( object ) {

		this.selector.select( object );

	},

	deselect: function () {

		this.selector.deselect();

	},

	execute: function ( cmd, optionalName ) {

		this.history.execute( cmd, optionalName );

	},

	undo: function () {

		this.history.undo();

	},

	redo: function () {

		this.history.redo();

	}

};

export { Editor };
