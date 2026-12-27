/* The My Packs page: the list of bought packs, the purchase history and adding older orders. Signing in is in account.js. */
( function () {
	var root = document.querySelector( '.ps-mine' ), account = window.psAccount;
	if ( ! root || ! account ) { return; }
	var el = account.el, link = account.link, data = account.data, note = '';

	function sloth( mood ) {
		var s = el( 'span', 'ps-sloth' );
		s.dataset.mood = mood;
		return s;
	}
	function press( name, text, act ) {
		var b = el( 'button', name, text );
		b.type = 'button';
		b.addEventListener( 'click', act );
		return b;
	}

	/* ---------- Signed out ---------- */

	function signedOut( text ) {
		var said = el( 'p', 'ps-mine-said', text );
		said.setAttribute( 'role', 'alert' );
		var b = press( 'ps-discord ps-mine-in', 'Sign in with Discord', function () {
			b.disabled = true;
			account.login( location.pathname ).catch( function ( e ) {
				b.disabled = false;
				said.textContent = e.text;
			} );
		} );
		root.replaceChildren( el( 'div', 'ps-mine-hi', '', [
			sloth( 'wave' ),
			el( 'h2', '', 'All your packs in one place' ),
			el( 'p', '', 'Sign in to download the packs you bought here or in my Discord server, always in the newest version.' ),
			b, said,
			el( 'p', 'ps-mine-small', 'I only get your Discord name and account number. I can\'t see your email, messages or servers.' )
		] ) );
	}

	/* ---------- Signed in ---------- */

	function card( p, me ) {
		var img = el( 'img' );
		img.src = p.img;
		img.alt = '';
		var get = p.zip ? link( p.zip, 'wp-element-button ps-pack-btn', 'Download' ) : el( 'p', 'ps-mine-small', 'The zip is missing right now. Message me on Discord.' );
		if ( p.zip ) {
			get.setAttribute( 'aria-label', 'Download ' + p.name );
			get.addEventListener( 'click', function () {
				if ( ! p.fresh ) { return; }
				p.fresh = false; // They have the newest version now.
				setTimeout( function () { account.set( me ); }, 300 );
			} );
		}
		return el( 'li', 'ps-mine-pack', '', [
			img,
			el( 'div', 'ps-mine-about', '', [
				el( 'h3', '', '', [ document.createTextNode( p.name + ' ' ), p.fresh ? el( 'span', 'ps-pack-badge', 'New version' ) : null ] ),
				el( 'p', 'ps-mine-small', 'Bought ' + p.bought + ( p.from === 'discord' ? ' on Discord' : '' ) + ( p.version ? '. Newest version: ' + p.version : '' ) ),
				p.news ? el( 'details', '', '', [ el( 'summary', '', 'What\'s new' ), el( 'p', 'ps-mine-news', p.news ) ] ) : null
			] ),
			el( 'div', 'ps-mine-do', '', [ get, p.page ? link( p.page, 'ps-mine-help', 'How to install' ) : null ] )
		] );
	}

	function history( me ) {
		if ( ! me.orders.length ) { return el( 'p', 'ps-mine-none', 'You haven\'t bought anything yet.' ); }
		var rows = me.orders.map( function ( o ) {
			return el( 'tr', '', '', [
				el( 'td', '', o.date ),
				el( 'td', '', '', [ el( 'b', '', o.name ), o.note ? el( 'span', 'ps-mine-tag', o.note ) : null ] ),
				el( 'td', '', o.price ),
				el( 'td', '', o.from ),
				el( 'td', '', '', [ el( 'code', '', o.number ) ] )
			] );
		} );
		var head = el( 'tr', '', '', [ 'Date', 'Pack', 'Price', 'Bought on', 'Order number' ].map( function ( t ) {
			var th = el( 'th', '', t );
			th.scope = 'col';
			return th;
		} ) );
		rows.forEach( function ( r ) { Array.prototype.forEach.call( r.children, function ( td, i ) { td.dataset.label = head.children[ i ].textContent; } ); } );
		return el( 'table', 'ps-mine-history', '', [ el( 'thead', '', '', [ head ] ), el( 'tbody', '', '', rows ) ] );
	}

	// Add an order that isn't in the list yet.
	function adder( me ) {
		var input = el( 'input', 'ps-field' ), add = el( 'button', 'wp-element-button', 'Add pack' ), spot = el( 'p', 'ps-mine-said' ), label = el( 'label', '', 'Order number' );
		input.id = 'ps-mine-number';
		input.placeholder = 'PS-XXXX-XXXX-XXXX';
		input.required = true;
		input.autocomplete = 'off';
		input.spellcheck = false;
		input.maxLength = 400;
		label.htmlFor = input.id;
		spot.setAttribute( 'role', 'alert' );
		var form = el( 'form', '', '', [ label, el( 'div', 'ps-mine-row', '', [ input, add ] ), spot ] );
		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			add.disabled = true;
			account.ask( 'claim', { number: input.value } ).then( account.set, function ( e ) {
				if ( e.code === 'ps_shop_signin' ) {
					note = e.text;
					account.set( { in: false } );
					return;
				}
				add.disabled = false;
				spot.textContent = e.text;
			} );
		} );
		var help = el( 'p', 'ps-mine-small', 'Your order number is on the thank-you window after you pay, and in your PayPal email as the Invoice ID. The download link works too. Can\'t find it? ' );
		help.append( account.outside( link( data.discord, '', 'Message me on Discord' ) ), '.' );
		var more = el( 'details', 'ps-mine-add', '', [ el( 'summary', '', 'Bought a pack without signing in?' ), help, form ] );
		more.open = ! me.packs.length;
		return more;
	}

	function signedIn( me ) {
		var past = location.hash === '#history', said = el( 'p', 'ps-mine-said is-good', me.said || '' );
		said.setAttribute( 'role', 'status' );
		var tabs = [ [ 'My Packs', '#packs', ! past ], [ 'Purchase history', '#history', past ] ].map( function ( t ) {
			var a = link( t[ 1 ], '', t[ 0 ] );
			if ( t[ 2 ] ) { a.setAttribute( 'aria-current', 'page' ); }
			return a;
		} );
		root.replaceChildren(
			el( 'div', 'ps-mine-top', '', [ el( 'nav', 'ps-mine-tabs', '', tabs ), el( 'p', '', '', [ document.createTextNode( 'Signed in as ' ), el( 'b', '', me.name ) ] ) ] ),
			said,
			past ? history( me ) : me.packs.length ? el( 'ul', 'ps-mine-packs', '', me.packs.map( function ( p ) { return card( p, me ); } ) ) : el( 'div', 'ps-mine-hi', '', [
				sloth( 'idle' ),
				el( 'h2', '', 'No packs here yet' ),
				el( 'p', '', 'Packs you buy while you\'re signed in show up here by themselves.' ),
				link( data.shop, 'wp-element-button', 'Go to the shop' )
			] ),
			adder( me )
		);
	}

	/* ---------- Start ---------- */

	var now = null;
	function draw( me ) {
		now = me;
		if ( me.in ) { signedIn( me ); } else { signedOut( note ); }
		note = '';
	}
	function broken( e ) {
		root.replaceChildren( el( 'div', 'ps-mine-hi', '', [ sloth( 'idle' ), el( 'h2', '', 'That didn\'t load' ), el( 'p', '', e.text ), press( 'wp-element-button', 'Try again', function () { account.load().catch( broken ); } ) ] ) );
	}
	account.on( draw );
	window.addEventListener( 'hashchange', function () {
		if ( now && now.in ) {
			now.said = '';
			signedIn( now );
		}
	} );
	note = account.why;
	account.ready.then( function ( me ) { if ( ! now ) { draw( me ); } }, broken );
}() );
