/* The account button in the header: signing in with Discord, recent packs, updates. Also used by shop.js and shop-mine.js.
   Pages are saved copies that look the same for everyone, so who is signed in is always asked from here. PHP side: inc/shop-mine.php. */
window.psAccount = ( function () {
	var data = window.psAccountData, listeners = [], me = null, signin = new URLSearchParams( location.search ).get( 'signin' );

	// Ask this site's server something. Resolves with its answer, or rejects with a message to show.
	function ask( step, send ) {
		return fetch( data.api + step, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify( send || {} ) } ).then( function ( r ) {
			return r.json().then( function ( j ) {
				if ( ! r.ok ) { throw { code: j.code, text: j.message, status: r.status }; }
				return j;
			} );
		} ).catch( function ( e ) {
			throw e.text ? e : { text: 'I couldn\'t reach the website. Check your internet and try again.' };
		} );
	}

	// Make an element. Text always goes in as plain text, never as HTML.
	function el( tag, name, text, inside ) {
		var e = document.createElement( tag );
		if ( name ) { e.className = name; }
		if ( text ) { e.textContent = text; }
		( inside || [] ).forEach( function ( x ) { if ( x ) { e.append( x ); } } );
		return e;
	}
	function link( href, name, text, inside ) {
		var a = el( 'a', name, text, inside );
		a.href = href;
		return a;
	}
	function outside( a ) {
		a.target = '_blank';
		a.rel = 'noopener';
		return a;
	}

	// Remember in this browser that someone is signed in, so other visitors' pages don't ask the server for nothing.
	function flag( on ) {
		try { if ( on ) { localStorage.setItem( 'ps-in', '1' ); } else { localStorage.removeItem( 'ps-in' ); } } catch ( e ) {}
	}
	function flagged() {
		try { return !! localStorage.getItem( 'ps-in' ); } catch ( e ) { return false; }
	}

	// Packs bought in this browser (saved by shop.js).
	function bought() {
		try { return JSON.parse( localStorage.getItem( 'ps-packs' ) ) || {}; } catch ( e ) { return {}; }
	}
	function keep( all ) {
		try { localStorage.setItem( 'ps-packs', JSON.stringify( all ) ); } catch ( e ) {}
	}

	function set( now ) {
		me = now;
		flag( me.in );
		draw();
		listeners.forEach( function ( f ) { f( me ); } );
		return me;
	}

	// Packs someone bought as a guest go into their account by themselves once they sign in.
	function save( now ) {
		var all = bought(), have = now.packs.map( function ( p ) { return p.key; } ), added = [];
		var todo = Object.keys( all ).filter( function ( k ) { return all[ k ].url && ! all[ k ].asked && have.indexOf( k ) < 0; } );
		return todo.reduce( function ( before, k ) {
			return before.then( function () {
				return ask( 'claim', { number: all[ k ].url } ).then( function ( r ) {
					added.push( all[ k ].name );
					now = r;
					all[ k ].asked = 1;
				}, function ( e ) {
					if ( e.status === 403 || e.status === 404 || e.status === 409 ) { all[ k ].asked = 1; } // It will never work, so don't try again.
				} );
			} );
		}, Promise.resolve() ).then( function () {
			if ( todo.length ) { keep( all ); }
			now.said = added.length ? added.join( ' and ' ) + ( added.length > 1 ? ' are' : ' is' ) + ' saved to your packs.' : '';
			return now;
		} );
	}

	function load() {
		return ask( 'me' ).then( function ( now ) { return now.in ? save( now ) : now; } ).then( set );
	}
	// Go to Discord's sign-in page and come back to this address afterwards.
	function login( back ) {
		return ask( 'login', { back: back || location.pathname } ).then( function ( r ) { location.href = r.url; } );
	}
	function logout() {
		return ask( 'out' ).then( function () {
			// Someone else may use this computer next, so forget the packs that are safe in the account.
			var all = bought();
			me.packs.forEach( function ( p ) { delete all[ p.key ]; } );
			keep( all );
			return set( { in: false } );
		} );
	}

	/* ---------- The menu ---------- */

	var root = document.querySelector( '.ps-acct' ), button = root && root.querySelector( 'button' ), menu = root && root.querySelector( '.ps-acct-menu' );

	function icon( path ) {
		var s = document.createElement( 'span' );
		s.className = 'ps-acct-i';
		s.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="' + path + '"/></svg>';
		return s;
	}
	var icons = { down: 'M10 3v9m-4-4 4 4 4-4M3 14v3h14v-3', bell: 'M5 14V9a5 5 0 0 1 10 0v5l1.5 1.5h-13zM8.5 17.5h3', list: 'M5 2.5h10v15l-2.5-1.5-2.5 1.5-2.5-1.5-2.5 1.5zM8 7h4M8 10.5h4', chat: 'M4 3h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-5l-4 3.5V14H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z' };

	function row( href, i, text, note, hot ) {
		return link( href, 'ps-acct-row', '', [ icon( icons[ i ] ), el( 'span', '', text ), note ? el( 'small', hot ? 'is-hot' : '', note ) : null ] );
	}
	function plural( n, word ) { return n + ' ' + word + ( n === 1 ? '' : 's' ); }

	function draw( problem ) {
		if ( ! root ) { return; }
		var said = el( 'p', 'ps-acct-said', problem || '' ), foot = el( 'div', 'ps-acct-foot' ), fresh = 0, body;
		said.setAttribute( 'role', 'status' );
		if ( me && me.in ) {
			fresh = me.packs.filter( function ( p ) { return p.fresh; } ).length;
			var out = el( 'button', '', 'Sign out' );
			out.type = 'button';
			out.addEventListener( 'click', function () {
				out.disabled = true;
				logout().then( function () { open( false ); }, function ( e ) { draw( e.text ); } );
			} );
			foot.append( out );
			var recent = me.packs.slice().sort( function ( a, b ) { return b.fresh - a.fresh; } ).slice( 0, 3 ).map( function ( p ) {
				var img = el( 'img' );
				img.src = p.img;
				img.alt = '';
				return link( data.mine, 'ps-acct-pack', '', [ img, el( 'span', '', '', [ el( 'b', '', p.name ), el( 'small', p.fresh ? 'is-new' : '', p.fresh ? 'New version ' + p.version.split( ',' )[ 0 ] : 'Bought ' + p.bought ) ] ) ] );
			} );
			body = [
				el( 'div', 'ps-acct-who', '', [ el( 'span', 'ps-acct-face', ( Array.from( me.name )[ 0 ] || '?' ).toUpperCase() ), el( 'div', '', '', [ el( 'b', '', me.name ), el( 'small', '', 'Signed in with Discord' ) ] ) ] ),
				el( 'div', 'ps-acct-cols', '', [
					el( 'div', '', '', [
						row( data.mine, 'down', 'My Packs', plural( me.packs.length, 'pack' ) ),
						row( data.mine, 'bell', 'Updates', fresh ? String( fresh ) : 'None', fresh ),
						row( data.mine + '#history', 'list', 'Purchase history' ),
						outside( row( data.discord, 'chat', 'Support' ) )
					] ),
					el( 'div', '', '', [ el( 'h2', '', 'Recent packs' ) ].concat( recent.length ? recent : [ el( 'p', '', 'Packs you buy show up here.' ), link( data.shop, 'wp-element-button', 'Go to the shop' ) ] ) )
				] )
			];
		} else {
			var into = el( 'button', 'ps-acct-discord', 'Sign in with Discord' );
			into.type = 'button';
			into.addEventListener( 'click', function () {
				into.disabled = true;
				login().catch( function ( e ) { draw( e.text ); } );
			} );
			body = [
				el( 'div', 'ps-acct-cols is-out', '', [
					el( 'div', '', '', [ el( 'b', '', 'Not signed in' ), into, el( 'p', '', 'You sign in on Discord\'s own page, so I never see your password. I only get your Discord name and account number.' ) ] ),
					el( 'div', '', '', [
						el( 'h2', '', 'What you get' ),
						el( 'div', 'ps-acct-perk', '', [ icon( icons.down ), el( 'span', '', '', [ el( 'b', '', 'Your packs, any time' ), el( 'small', '', 'Download anything you bought again.' ) ] ) ] ),
						el( 'div', 'ps-acct-perk', '', [ icon( icons.bell ), el( 'span', '', '', [ el( 'b', '', 'Every update' ), el( 'small', '', 'See when a pack has a new version.' ) ] ) ] ),
						el( 'div', 'ps-acct-perk', '', [ icon( icons.list ), el( 'span', '', '', [ el( 'b', '', 'Purchase history' ), el( 'small', '', 'Your orders from here and my Discord.' ) ] ) ] )
					] )
				] )
			];
		}
		if ( data.staff ) { // The staff login, as a small paw so visitors don't take it for theirs.
			var paw = link( data.staff, 'ps-acct-paw' );
			paw.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><g fill="currentColor"><ellipse cx="3.6" cy="9.2" rx="1.8" ry="2.3"/><ellipse cx="7.6" cy="5" rx="1.9" ry="2.5"/><ellipse cx="12.4" cy="5" rx="1.9" ry="2.5"/><ellipse cx="16.4" cy="9.2" rx="1.8" ry="2.3"/><path d="M10 9.2c2.6 0 5 3.2 5 5.4 0 1.7-1.3 2.5-2.7 2.2-1.6-.4-3-.4-4.6 0C6.3 17.1 5 16.3 5 14.600c0-2.2 2.4-5.4 5-5.400z"/></g></svg>';
			paw.setAttribute( 'aria-label', 'Login' );
			foot.append( paw );
		}
		root.classList.toggle( 'is-in', !! ( me && me.in ) );
		button.querySelector( '.ps-acct-name' ).textContent = me && me.in ? me.name : 'Sign in';
		button.setAttribute( 'aria-label', me && me.in ? 'Your account, ' + me.name + ( fresh ? ', ' + plural( fresh, 'pack update' ) : '' ) : 'Sign in' );
		var badge = button.querySelector( '.ps-acct-badge' );
		if ( badge ) { badge.remove(); }
		if ( fresh ) { button.append( el( 'span', 'ps-acct-badge', String( fresh ) ) ); }
		menu.replaceChildren.apply( menu, body.concat( said, foot.childNodes.length ? foot : [] ) );
	}
	function open( on ) {
		menu.hidden = ! on;
		button.setAttribute( 'aria-expanded', on );
	}
	if ( root ) {
		draw();
		button.addEventListener( 'click', function () { open( menu.hidden ); } );
		document.addEventListener( 'click', function ( e ) { if ( ! menu.hidden && ! e.composedPath().includes( root ) ) { open( false ); } } );
		document.addEventListener( 'keydown', function ( e ) { if ( e.key === 'Escape' && ! menu.hidden ) { open( false ); button.focus(); } } );
		// Links to the page you're already on only change the part after #, so close the menu.
		menu.addEventListener( 'click', function ( e ) { if ( e.target.closest( 'a' ) ) { open( false ); } } );
	}

	/* ---------- Start ---------- */

	var why = {
		cancelled: 'You didn\'t finish signing in. Press the button to try again.',
		failed: 'Discord didn\'t answer the way I expected. Please try again.',
		again: 'That sign-in took too long or came from another tab. Please try again.'
	}[ signin ] || '', page = !! document.querySelector( '.ps-mine' );
	if ( signin ) {
		var url = new URL( location.href );
		url.searchParams.delete( 'signin' );
		history.replaceState( null, '', url.pathname + url.search + url.hash );
	}
	// "ready" is who's here now. Pages that need it wait for it.
	var ready = signin === 'ok' || page || flagged() ? load() : Promise.resolve( { in: false } );
	ready.then( function () { if ( why && ! page && root ) { draw( why ); open( true ); } }, function () {} );
	// Coming back with the browser's Back button can show old information, also after signing out.
	window.addEventListener( 'pageshow', function ( e ) { if ( e.persisted ) { load().catch( function () {} ); } } );

	return { data: data, ask: ask, el: el, link: link, outside: outside, load: load, login: login, logout: logout, set: set, ready: ready, why: why, on: function ( f ) { listeners.push( f ); } };
}() );
