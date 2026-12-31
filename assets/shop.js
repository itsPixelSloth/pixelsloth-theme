/* Pack shop: checkout window, turning models and the sale pop-up. Payments happen in inc/shop-pay.php. */
( function () {
	var box = document.querySelector( '.ps-buy' );
	if ( ! box ) { return; }
	var body = box.querySelector( '.ps-buy-in' ), pack = {};

	function show( html ) {
		body.innerHTML = html;
		body.querySelectorAll( '[data-name]' ).forEach( function ( e ) { e.textContent = pack.name; } );
		body.querySelectorAll( '[data-price]' ).forEach( function ( e ) { e.textContent = '$' + pack.price; } );
		body.querySelectorAll( '[data-mine]' ).forEach( function ( e ) { e.href = box.dataset.mine; } );
		body.querySelectorAll( '[data-img]' ).forEach( function ( e ) { e.src = pack.img; } );
	}
	var item = '<div class="ps-buy-item"><img data-img alt=""><div><strong data-name></strong><p class="ps-price" data-price></p></div></div>';

	function discord( text ) {
		return '<a class="ps-discord" href="' + box.dataset.discord + '" target="_blank" rel="noopener"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 2h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-5l-5 4v-4H4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm2 5.2v2.6h2.4V7.2zm5.6 0v2.6H14V7.2z"/></svg>' + text + '</a>';
	}

	function say( mood, text ) {
		return '<div class="ps-buy-hi"><span class="ps-sloth" data-mood="' + mood + '"></span><h2 id="ps-buy-title">' + text + '</h2></div>';
	}

	// Ask this site's server to do one step. Resolves with its answer, or rejects with a message to show.
	function ask( step, data ) {
		var headers = { 'Content-Type': 'application/json' };
		if ( box.dataset.nonce ) { headers[ 'X-WP-Nonce' ] = box.dataset.nonce; }
		return fetch( box.dataset.api + step, { method: 'POST', headers: headers, credentials: 'same-origin', body: JSON.stringify( data ) } ).then( function ( r ) {
			return r.json().then( function ( j ) {
				if ( ! r.ok ) { throw { code: j.code, text: j.message }; }
				return j;
			} );
		} ).catch( function ( e ) {
			throw e.text ? e : { code: 'ps_shop_retry', text: 'I couldn\'t reach the shop. Check your internet and try again.' };
		} );
	}

	// Packs bought in this browser, so the download can be found again.
	function mine() {
		try { return JSON.parse( localStorage.getItem( 'ps-packs' ) ) || {}; } catch ( e ) { return {}; }
	}
	function keep( sale ) {
		var all = mine();
		all[ sale.pack ] = sale;
		try { localStorage.setItem( 'ps-packs', JSON.stringify( all ) ); } catch ( e ) {}
	}

	var account = window.psAccount, me = { in: false }; // account.js only loads when My Packs is on.

	function paypal( text ) {
		return '<button class="wp-element-button ps-pack-btn ps-paypal" type="button">' + text + '</button><p class="ps-buy-err" role="alert"></p>';
	}
	var rules = '<p class="ps-buy-small">For use on your own server. Please don\'t resell or share the files.</p>';

	function start() {
		var old = mine()[ pack.key ], own = me.in && me.packs.filter( function ( p ) { return p.key === pack.key; } )[ 0 ];
		if ( old && old.until * 1000 < Date.now() ) { old = null; }
		if ( own ) {
			show( say( 'talk', 'You have this one!' ) + item +
				( own.zip ? '<a class="wp-element-button ps-pack-btn ps-zip">Download the zip</a>' : '' ) +
				'<p class="ps-buy-small">You bought it already, so you don\'t need to pay again. It\'s always in <a data-mine>My Packs</a>.</p>' + discord( 'Need help? Join my Discord' ) );
			if ( own.zip ) { body.querySelector( '.ps-zip' ).href = own.zip; }
			return;
		}
		show( say( 'talk', old ? 'You have this one!' : 'Great pick!' ) + item +
			( old ? '<a class="wp-element-button ps-pack-btn ps-zip">Download the zip again</a><p class="ps-buy-small">Or buy it again:</p>' : '' ) +
			( ! account ? paypal( 'Pay with PayPal or card' ) + '<p class="ps-buy-small">Your zip downloads right here after you pay.</p>' :
				me.in ? paypal( 'Pay with PayPal or card' ) + '<p class="ps-buy-small">Signed in as <b data-me></b>. Your pack saves to <a data-mine>My Packs</a> by itself.</p>' :
				'<button class="ps-discord ps-buy-in-btn" type="button">Sign in with Discord to buy</button><p class="ps-buy-small">Your pack saves to your account, so you can download it any time and get every update.</p>' +
				paypal( 'Pay as a guest' ) + '<p class="ps-buy-small">Guests get a download link that works for 30 days.</p>' ) +
			( account && ! me.in ? '' : discord( 'Need help? Join my Discord' ) ) + rules );
		if ( old ) { body.querySelector( '.ps-zip' ).href = old.url; }
		if ( me.in ) { body.querySelector( '[data-me]' ).textContent = me.name; }
		var pay = body.querySelector( '.ps-paypal' ), sign = body.querySelector( '.ps-buy-in-btn' ), err = body.querySelector( '.ps-buy-err' ), label = pay.textContent;
		pay.addEventListener( 'click', function () {
			pay.disabled = true;
			pay.textContent = 'Opening PayPal...';
			ask( 'start', { pack: pack.key, price: pack.price } ).then( function ( r ) {
				location.href = r.url;
			}, function ( e ) {
				pay.disabled = false;
				pay.textContent = label;
				err.textContent = e.text;
			} );
		} );
		if ( sign ) {
			sign.addEventListener( 'click', function () {
				sign.disabled = true;
				account.login( location.pathname + '?buy=' + pack.key ).catch( function ( e ) { // Comes back to this window.
					sign.disabled = false;
					err.textContent = e.text;
				} );
			} );
		}
	}

	function done( sale ) {
		show( say( 'wave', 'Thank you! Your pack is ready' ) + item +
			'<a class="wp-element-button ps-pack-btn ps-zip">Download the zip</a>' +
			( sale.mine ? '<p class="ps-buy-small">It\'s saved to <a data-mine>My Packs</a>, so you can always get it again. Order number: <b data-number></b></p>' :
				box.dataset.mine ? '<button class="ps-buy-keep" type="button">Save it to my account</button><p class="ps-buy-small">Signs you in with Discord, so you can download it any time and get every update. Without that, this link works for 30 days. Order number: <b data-number></b></p>' :
				'<p class="ps-buy-small">Save the file somewhere safe. This link works for 30 days. Order number: <b data-number></b></p>' ) +
			discord( 'Join my Discord for help' ) );
		body.querySelector( '.ps-zip' ).href = sale.url;
		body.querySelector( '[data-number]' ).textContent = sale.number;
		var save = body.querySelector( '.ps-buy-keep' );
		if ( save ) {
			save.addEventListener( 'click', function () { // Back on My Packs, account.js adds the pack by itself.
				save.disabled = true;
				account.login( new URL( box.dataset.mine ).pathname ).catch( function ( e ) {
					save.disabled = false;
					save.textContent = e.text;
				} );
			} );
		}
		var bits = document.createElement( 'span' ), colors = [ '#58b7ff', '#ab74ff', '#ff5c68', '#ffbe46', '#fffaf3' ];
		bits.className = 'ps-bits';
		for ( var i = 0; i < 36; i++ ) {
			var bit = document.createElement( 'i' );
			bit.style.cssText = 'left:' + ( i * 37 % 100 ) + '%;background:' + colors[ i % 5 ] + ';--dx:' + ( i * 29 % 80 - 40 ) + 'px;animation-delay:' + ( i * 7 % 12 ) / 14 + 's';
			bits.appendChild( bit );
		}
		body.appendChild( bits );
	}

	// Back from PayPal: finish the payment and show the download.
	function finish( id ) {
		pack = { name: '', price: '', img: '' };
		body.innerHTML = say( 'talk', 'Finishing your payment...' ) + '<p class="ps-buy-small">This takes a few seconds. Please keep this page open.</p>';
		ask( 'finish', { order: id } ).then( function ( sale ) {
			var button = document.querySelector( '[data-pack="' + sale.pack + '"]' );
			history.replaceState( null, '', location.pathname );
			pack = { key: sale.pack, name: sale.name, price: sale.price, img: button ? button.dataset.img : '' };
			keep( sale );
			done( sale );
			if ( account && sale.mine ) { account.load().catch( function () {} ); } // So the account menu shows it too.
		}, function ( e ) {
			var again = e.code === 'ps_shop_retry';
			body.innerHTML = say( 'idle', again ? 'Almost there' : 'That didn\'t work' ) + '<p class="ps-buy-err" role="alert"></p>' +
				( again ? '<button class="wp-element-button ps-pack-btn" type="button">Try again</button>' : '' ) + discord( 'Need help? Join my Discord' );
			body.querySelector( '.ps-buy-err' ).textContent = e.text;
			if ( again ) {
				body.querySelector( 'button' ).addEventListener( 'click', function () { finish( id ); } );
			} else {
				history.replaceState( null, '', location.pathname );
			}
		} );
	}

	function open( b ) {
		pack = { key: b.dataset.pack, name: b.dataset.name, price: b.dataset.price, img: b.dataset.img };
		function go() {
			start();
			if ( ! box.open ) { box.showModal(); }
		}
		if ( ! account ) { go(); return; }
		account.ready.then( go, go );
	}
	if ( account ) { account.on( function ( now ) { me = now; } ); }
	document.querySelectorAll( '[data-pack]' ).forEach( function ( b ) {
		b.addEventListener( 'click', function () { open( b ); } );
	} );
	box.querySelector( '.ps-buy-x' ).addEventListener( 'click', function () { box.close(); } );
	box.addEventListener( 'click', function ( e ) { if ( e.target === box ) { box.close(); } } );

	var back = new URLSearchParams( location.search );
	if ( back.get( 'ps_paid' ) === '1' && back.get( 'token' ) ) {
		finish( back.get( 'token' ) );
		box.showModal();
	} else if ( back.has( 'ps_paid' ) ) { // They pressed cancel on PayPal's page.
		history.replaceState( null, '', location.pathname );
	} else if ( back.has( 'buy' ) ) { // Back from signing in, so carry on with the pack they picked.
		history.replaceState( null, '', location.pathname );
		document.querySelectorAll( 'button[data-pack]:not(:disabled)' ).forEach( function ( b ) {
			if ( b.dataset.pack === back.get( 'buy' ) && ! box.open ) { open( b ); }
		} );
	}
}() );

( function () {
	var calm = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

	// Models turn one step at a time, stop while off screen, and can be dragged round.
	document.querySelectorAll( '[data-spin]' ).forEach( function ( el, n ) {
		var img = el.querySelector( 'img' ), rest = el.classList.contains( 'is-hat' ) ? 4 : el.classList.contains( 'is-tail' ) ? 3 : 1, frame = rest, wait = 8, seen = false, drag = null;
		function draw() { img.style.transform = 'translateX(' + -6.25 * ( ( frame % 16 + 16 ) % 16 ) + '%)'; }
		draw();
		new IntersectionObserver( function ( e ) { seen = e[ 0 ].isIntersecting; } ).observe( el );
		if ( ! calm ) {
			setTimeout( function () { setInterval( function () {
				if ( ! seen || drag ) { return; }
				if ( wait > 0 ) { wait--; return; }
				frame++;
				draw();
				if ( frame % 16 === rest ) { wait = 8; }
			}, 150 ); }, n * 60 );
		}
		el.addEventListener( 'pointerdown', function ( e ) { drag = { x: e.clientX, f: frame }; el.setPointerCapture( e.pointerId ); } );
		el.addEventListener( 'pointermove', function ( e ) { if ( drag ) { frame = drag.f + Math.round( ( drag.x - e.clientX ) / 14 ); draw(); } } );
		[ 'pointerup', 'pointercancel' ].forEach( function ( t ) { el.addEventListener( t, function () { drag = null; } ); } );
	} );

	// Count one look at this pack for the stats, once per visit. Staff don't count.
	var page = document.querySelector( '.ps-packpage[data-seen]' );
	if ( page && ! document.body.classList.contains( 'logged-in' ) ) {
		var seenId = 'ps-seen-' + page.dataset.seen, counted = null;
		try { counted = sessionStorage.getItem( seenId ); sessionStorage.setItem( seenId, '1' ); } catch ( e ) {}
		if ( ! counted ) {
			fetch( page.dataset.count, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify( { pack: page.dataset.seen } ), keepalive: true } ).catch( function () {} );
		}
	}

	// A pack's page: the small pictures switch the big one.
	document.querySelectorAll( '.ps-gallery' ).forEach( function ( g ) {
		var slides = g.querySelectorAll( 'figure' ), thumbs = g.querySelectorAll( '.ps-thumbs button' );
		thumbs.forEach( function ( t, i ) {
			t.addEventListener( 'click', function () {
				slides.forEach( function ( s, n ) { s.hidden = n !== i; } );
				thumbs.forEach( function ( o, n ) { o.setAttribute( 'aria-pressed', n === i ); } );
			} );
		} );
	} );

	// Arrows on the box flip between the models that can be turned.
	document.querySelectorAll( '.ps-flip' ).forEach( function ( box ) {
		var models = box.querySelectorAll( '.ps-art--one' ), text = box.parentNode.querySelectorAll( '.ps-flip-cap > span' ), now = 0;
		box.querySelectorAll( '.ps-flip-btn' ).forEach( function ( b ) {
			b.addEventListener( 'click', function () {
				now = ( now + Number( b.dataset.step ) + models.length ) % models.length;
				models.forEach( function ( m, n ) { m.hidden = n !== now; m.querySelector( 'img' ).loading = 'eager'; } );
				text[ 0 ].textContent = models[ now ].dataset.name;
				text[ 1 ].textContent = ( now + 1 ) + ' of ' + models.length;
			} );
		} );
	} );

	// Sale pop-up. The full bubble shows once per visit, then only the sloth with a small tag. Closing it hides that sale for good.
	var pop = document.querySelector( '.ps-pop' ), timer;
	if ( ! pop ) { return; }
	var sloth = pop.querySelector( '.ps-pop-sloth' ), link = pop.querySelector( 'a' ), id = 'ps-sale-' + pop.dataset.sale;
	function had( store ) { try { return window[ store ].getItem( id ); } catch ( e ) { return null; } }
	function remember( store ) { try { window[ store ].setItem( id, '1' ); } catch ( e ) {} }
	function open( on ) {
		clearTimeout( timer );
		pop.classList.toggle( 'is-small', ! on );
		sloth.setAttribute( 'aria-expanded', on );
		pop.querySelector( '.ps-sloth' ).dataset.mood = on ? 'wave' : 'idle';
	}
	if ( had( 'localStorage' ) ) { return; }
	sloth.dataset.off = pop.dataset.off;
	sloth.addEventListener( 'click', function () { open( pop.classList.contains( 'is-small' ) ); } );
	pop.querySelector( '.ps-pop-x' ).addEventListener( 'click', function () { remember( 'localStorage' ); pop.remove(); } );
	link.addEventListener( 'click', function ( e ) {
		var here = link.pathname === location.pathname && document.querySelector( '.ps-packpage, .ps-packs' );
		open( false );
		if ( ! here ) { return; } // On other pages the link opens the shop or the pack.
		e.preventDefault();
		here.scrollIntoView( { behavior: calm ? 'auto' : 'smooth', block: 'start' } );
	} );
	setTimeout( function () {
		if ( ! pop.isConnected ) { return; }
		open( ! had( 'sessionStorage' ) );
		remember( 'sessionStorage' );
		pop.hidden = false;
		timer = setTimeout( function () { open( false ); }, 9000 );
	}, 2500 );
}() );
