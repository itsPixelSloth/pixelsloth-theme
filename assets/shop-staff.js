/* Staff shop page: sends the forms, fills in the pack window. The PHP side is inc/shop-staff.php. */
( function () {
	var root = document.querySelector( '.ps-ss' );
	if ( ! root ) { return; }
	var win = root.querySelector( '.ps-ss-win' ), form = win.querySelector( 'form' ), dirty = false, open = null, urls = [];

	function say( spot, list ) {
		spot.textContent = '';
		list.forEach( function ( line ) {
			var p = document.createElement( 'p' );
			p.className = 'is-' + line[ 0 ];
			p.textContent = line[ 1 ];
			spot.append( p );
		} );
		if ( list.length ) { spot.scrollIntoView( { block: 'nearest' } ); }
	}
	function send( data, spot ) {
		data.append( 'action', 'ps_shop_staff' );
		data.append( 'nonce', root.dataset.nonce );
		return fetch( root.dataset.ajax, { method: 'POST', body: data, credentials: 'same-origin' } ).then( function ( r ) {
			return r.text().then( function ( t ) {
				try {
					var j = JSON.parse( t );
					if ( j && j.said ) { return j; }
				} catch ( e ) {}
				// WordPress answers "0" when a file was so big that the server dropped the whole form.
				var files = false;
				data.forEach( function ( v ) { files = files || ( v instanceof File && v.size > 0 ); } );
				return { said: [ [ 'error', files ? 'The website didn\'t take that. The files are probably too big, so try them one at a time or make them smaller.' : 'That didn\'t work. Refresh the page and try again.' ] ] };
			} );
		}, function () {
			return { said: [ [ 'error', 'I couldn\'t reach the website. Check your internet and try again.' ] ] };
		} ).then( function ( j ) {
			say( spot, j.said );
			return j;
		} );
	}
	// After a change the page loads again, and the message shows at the top.
	function again( j ) {
		dirty = false;
		try { sessionStorage.setItem( 'ps-ss-said', JSON.stringify( j.said ) ); } catch ( e ) {}
		location.reload();
	}
	var top = document.createElement( 'div' );
	top.className = 'ps-ss-said';
	top.setAttribute( 'role', 'status' );
	root.prepend( top );
	try {
		var told = JSON.parse( sessionStorage.getItem( 'ps-ss-said' ) || '[]' );
		sessionStorage.removeItem( 'ps-ss-said' );
		if ( told.length ) { say( top, told ); }
	} catch ( e ) {}

	root.querySelectorAll( '[data-shop-form]' ).forEach( function ( f ) {
		f.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			var data = new FormData( f ), spot = f.querySelector( '.ps-ss-said' ), b = e.submitter, all = f.querySelectorAll( 'button' ), was = b && b.textContent;
			if ( b && b.name ) { data.set( b.name, b.value ); }
			if ( b && b.value === 'open' && b.getAttribute( 'aria-pressed' ) !== 'true' && ! b.dataset.sure ) {
				b.dataset.sure = '1';
				say( spot, [ [ 'note', 'This opens the shop for everyone, with real money. Press Open once more to do it.' ] ] );
				return;
			}
			if ( f === form ) {
				data.set( 'keep', Array.prototype.map.call( f.querySelectorAll( '[data-pic]' ), function ( p ) { return p.dataset.pic; } ).join() );
			}
			all.forEach( function ( x ) { x.disabled = true; } );
			if ( b && ! b.name ) { b.textContent = 'Saving...'; }
			send( data, spot ).then( function ( j ) {
				// A pack that saved with a problem in one file also loads again, or a second press would add it twice.
				if ( j.ok || j.said[ 0 ][ 0 ] === 'success' ) { again( j ); return; }
				all.forEach( function ( x ) { x.disabled = false; } );
				if ( b && ! b.name ) { b.textContent = was; }
			} );
		} );
	} );

	/* ---------- Pack window ---------- */

	function part( name ) { return form.querySelector( '[data-' + name + ']' ); }
	function show( data ) {
		form.reset();
		urls.splice( 0 ).forEach( URL.revokeObjectURL );
		dirty = false;
		say( form.querySelector( '.ps-ss-said' ), [] );
		delete form.querySelector( '.ps-ss-said' ).dataset.sure;
		open = data;
		win.querySelector( 'h2' ).textContent = data ? data.fields.name : 'Add a pack';
		form.elements.key.value = data ? data.key : '';
		var fields = data ? data.fields : { install: root.dataset.install, needs: 'Nexo plugin' };
		Object.keys( fields ).forEach( function ( n ) { form.elements[ n ].value = fields[ n ] || ''; } );
		form.elements.new.checked = data ? data.new : true;
		form.elements.hidden.checked = data ? data.hidden : false;
		form.elements.picture.required = ! data;
		part( 'picture' ).hidden = ! data;
		part( 'picture' ).src = data ? data.picture : '';
		part( 'picture-hint' ).textContent = data && ! data.custom && ! data.own ? 'This pack has a moving picture. A thumbnail you add here replaces it.' : 'Square or wide. A moving GIF works too.';
		part( 'moving' ).hidden = ! data || data.custom || ! data.own;
		part( 'zip' ).textContent = data && data.zip ? data.zip : 'No zip yet. The pack says "Coming soon" until you add one.';
		part( 'delete' ).hidden = ! data || ! data.custom;
		part( 'delete' ).textContent = 'Delete pack';
		part( 'pics' ).textContent = '';
		( data ? data.pics : [] ).forEach( function ( p ) {
			var b = document.createElement( 'button' ), i = document.createElement( 'img' );
			b.type = 'button';
			b.dataset.pic = p[ 0 ];
			b.setAttribute( 'aria-label', 'Remove this picture' );
			i.src = p[ 1 ];
			i.alt = '';
			b.append( i );
			b.addEventListener( 'click', function () { b.remove(); dirty = true; } );
			part( 'pics' ).append( b );
		} );
		form.querySelector( 'details' ).open = false;
		win.showModal();
		win.scrollTop = 0;
	}
	function close() {
		var spot = form.querySelector( '.ps-ss-said' );
		if ( dirty && ! spot.dataset.sure ) {
			spot.dataset.sure = '1';
			say( spot, [ [ 'note', 'You have changes that aren\'t saved. Press Cancel again to throw them away.' ] ] );
			return;
		}
		dirty = false;
		win.close();
	}
	form.addEventListener( 'input', function () { dirty = true; delete form.querySelector( '.ps-ss-said' ).dataset.sure; } );
	form.elements.picture.addEventListener( 'change', function () {
		if ( ! this.files[ 0 ] ) { return; }
		urls.push( URL.createObjectURL( this.files[ 0 ] ) );
		part( 'picture' ).src = urls[ urls.length - 1 ];
		part( 'picture' ).hidden = false;
	} );
	win.addEventListener( 'cancel', function ( e ) { if ( e.target === win ) { e.preventDefault(); close(); } } );
	part( 'close' ).addEventListener( 'click', close );
	window.addEventListener( 'beforeunload', function ( e ) { if ( dirty ) { e.preventDefault(); } } );

	part( 'delete' ).addEventListener( 'click', function () {
		if ( this.textContent === 'Delete pack' ) { this.textContent = 'Really delete it?'; return; }
		var data = new FormData(), b = this;
		data.append( 'do', 'delete' );
		data.append( 'key', open.key );
		b.disabled = true;
		send( data, form.querySelector( '.ps-ss-said' ) ).then( function ( j ) {
			b.disabled = false;
			b.textContent = 'Delete pack';
			if ( j.ok ) { again( j ); }
		} );
	} );
	root.querySelector( '[data-add]' ).addEventListener( 'click', function () { show( null ); } );

	/* ---------- Pack list ---------- */

	var list = root.querySelector( '.ps-ss-packs' ), wait;
	list.addEventListener( 'click', function ( e ) {
		var b = e.target.closest( 'button' ), row = e.target.closest( 'li' );
		if ( ! b ) { return; }
		if ( b.hasAttribute( 'data-new' ) ) { fresh( row ); return; }
		if ( b.hasAttribute( 'data-edit' ) ) { show( JSON.parse( row.dataset.pack ) ); return; }
		var up = b.dataset.move === '-1', other = up ? row.previousElementSibling : row.nextElementSibling;
		if ( ! other ) { return; }
		other[ up ? 'before' : 'after' ]( row );
		b.focus();
		clearTimeout( wait );
		wait = setTimeout( function () {
			var data = new FormData();
			data.append( 'do', 'order' );
			data.append( 'keys', Array.prototype.map.call( list.children, function ( r ) { return r.dataset.key; } ).join() );
			send( data, root.querySelector( '[data-order-said]' ) );
		}, 600 );
	} );

	/* ---------- New version: a button, or drop a zip on the pack ---------- */

	var next = root.querySelector( '.ps-ss-win--new' ), nextForm = next.querySelector( 'form' );
	function fresh( row, files ) {
		nextForm.reset();
		say( nextForm.querySelector( '.ps-ss-said' ), [] );
		next.querySelector( 'h2' ).textContent = 'New version of ' + row.querySelector( 'b' ).textContent;
		nextForm.elements.key.value = row.dataset.key;
		if ( files ) { nextForm.elements.zip.files = files; }
		next.showModal();
		if ( files ) { nextForm.elements.whatsnew.focus(); }
	}
	next.querySelector( '[data-close]' ).addEventListener( 'click', function () { next.close(); } );

	var over = null;
	function mark( row ) {
		if ( over === row ) { return; }
		if ( over ) { over.classList.remove( 'is-over' ); }
		over = row;
		if ( over ) { over.classList.add( 'is-over' ); }
	}
	function hasFile( e ) { return e.dataTransfer && Array.prototype.indexOf.call( e.dataTransfer.types, 'Files' ) > -1; }
	function field( e ) { return e.target.closest && e.target.closest( 'input[type="file"]' ); }
	document.addEventListener( 'dragover', function ( e ) {
		if ( ! hasFile( e ) || field( e ) ) { return; }
		e.preventDefault(); // Otherwise a zip dropped beside a pack would leave this page.
		mark( e.target.closest( '.ps-ss-pack' ) );
	} );
	document.addEventListener( 'dragleave', function ( e ) { if ( ! e.relatedTarget ) { mark( null ); } } );
	document.addEventListener( 'drop', function ( e ) {
		if ( ! hasFile( e ) || field( e ) ) { return; }
		e.preventDefault();
		var row = over, files = e.dataTransfer.files;
		mark( null );
		if ( ! row ) { return; }
		if ( files.length !== 1 || ! /\.zip$/i.test( files[ 0 ].name ) ) {
			say( root.querySelector( '[data-order-said]' ), [ [ 'error', 'Drop one .zip file on the pack.' ] ] );
			return;
		}
		fresh( row, files );
	} );

	/* ---------- Copy buttons ---------- */

	root.addEventListener( 'click', function ( e ) {
		var b = e.target.closest( '[data-copy]' ), was = b && b.textContent;
		if ( ! b ) { return; }
		navigator.clipboard.writeText( b.dataset.copy ).then( function () {
			b.textContent = 'Copied';
			setTimeout( function () { b.textContent = was; }, 1500 );
		}, function () { window.prompt( 'Copy this:', b.dataset.copy ); } );
	} );
	if ( location.hash === '#my-packs' ) { root.querySelector( '#my-packs' ).open = true; }

	/* ---------- Orders ---------- */

	var find = root.querySelector( '[data-find]' );
	if ( ! find ) { return; }
	find.addEventListener( 'input', function () {
		var q = find.value.trim().toLowerCase(), any = false;
		root.querySelectorAll( '.ps-ss-orders li' ).forEach( function ( r ) {
			r.hidden = r.dataset.text.indexOf( q ) < 0;
			any = any || ! r.hidden;
		} );
		root.querySelector( '[data-none]' ).hidden = any;
	} );
	root.querySelector( '.ps-ss-orders' ).addEventListener( 'click', function ( e ) {
		var b = e.target.closest( 'button' );
		if ( ! b || b.dataset.copy ) { return; }
		var data = new FormData();
		data.append( 'do', b.dataset.unlink ? 'unlink' : 'link' );
		data.append( 'order', b.dataset.unlink || b.dataset.link );
		data.append( 'on', b.dataset.on || '' );
		b.disabled = true;
		send( data, top ).then( function ( j ) { if ( j.ok ) { again( j ); } else { b.disabled = false; } } );
	} );
}() );
