import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';

type User = { id?: number; email: string; role: string };
type Book = {
  id: number; title: string; author: string; genre: string; description?: string;
  price: number; stock: number; digital?: number; active?: number;
  publisher?: string; edition?: string; format?: string; isbn?: string;
  weight?: number; length?: number; width?: number; height?: number;
};
type Order = { id: number; status: string; total: number; shipping: number; address?: string; tracking?: string; items: {id?:number;title:string;qty:number;digital?:number}[] };
type View = 'shop' | 'product' | 'account' | 'admin';

const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(API + path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (path === '/api/download') {
    if (!response.ok) throw new Error('Não foi possível baixar o arquivo.');
    return await response.blob() as T;
  }
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.error || 'Não foi possível concluir a operação.');
  return data as T;
}
const money = (value: number) => (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const coverColors = ['cover-forest','cover-terracotta','cover-plum','cover-blue','cover-olive'];
const coverClass = (genre = '') => coverColors[[...genre].reduce((sum, char) => sum + char.charCodeAt(0), 0) % coverColors.length];
const cartStorage = 'livraria.cart.v2';

function BookCover({ book, large = false }: { book: Book; large?: boolean }) {
  return <div className={`book-cover ${coverClass(book.genre)} ${large ? 'book-cover-large' : ''}`}>
    <span className="cover-mark">L<span>O</span></span>
    <div className="cover-art"><i /><i /><i /></div>
    <div className="cover-copy"><small>{book.genre || 'Literatura'}</small><strong>{book.title}</strong><em>{book.author}</em></div>
    <span className="cover-spine" />
  </div>;
}

export default function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>('shop');
  const [selected, setSelected] = useState<Book | null>(null);
  const [cart, setCart] = useState<Record<number, number>>(() => {
    try { return JSON.parse(localStorage.getItem(cartStorage) || '{}'); } catch { return {}; }
  });
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('Todos');
  const [sort, setSort] = useState('featured');
  const [publisher, setPublisher] = useState('Todas');
  const [maxPrice, setMaxPrice] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login'|'register'|'recover'>('login');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [admin, setAdmin] = useState<any>(null);
  const [staff, setStaff] = useState<any>(null);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3600); };
  const refresh = async () => {
    const [catalog, me] = await Promise.all([request<Book[]>('/api/books'), request<User | null>('/api/me')]);
    setBooks(catalog); setUser(me);
    return me;
  };
  useEffect(() => {
    void refresh().catch(error => notify(error.message));
    const resetToken = window.location.hash.startsWith('#reset=') ? window.location.hash.slice(7) : '';
    if (resetToken) { setAuthMode('recover'); setAuthOpen(true); }
  }, []);
  useEffect(() => { localStorage.setItem(cartStorage, JSON.stringify(cart)); }, [cart]);

  const genres = useMemo(() => ['Todos', ...Array.from(new Set(books.map(book => book.genre).filter(Boolean))).sort()], [books]);
  const publishers = useMemo(() => ['Todas', ...Array.from(new Set(books.map(book => book.publisher).filter(Boolean))).sort()], [books]);
  const filtered = useMemo(() => {
    const result = books.filter(book => {
      const matchesText = `${book.title} ${book.author} ${book.genre} ${book.publisher || ''}`.toLowerCase().includes(query.toLowerCase());
      const matchesGenre = genre === 'Todos' || book.genre === genre;
      const matchesPublisher = publisher === 'Todas' || book.publisher === publisher;
      const matchesPrice = !maxPrice || book.price <= Number(maxPrice) * 100;
      const matchesAvailability = !availableOnly || !!book.digital || book.stock > 0;
      return matchesText && matchesGenre && matchesPublisher && matchesPrice && matchesAvailability;
    });
    if (sort === 'price-low') result.sort((a,b) => a.price-b.price);
    if (sort === 'price-high') result.sort((a,b) => b.price-a.price);
    if (sort === 'title') result.sort((a,b) => a.title.localeCompare(b.title, 'pt-BR'));
    return result;
  }, [books, query, genre, publisher, maxPrice, availableOnly, sort]);
  const cartItems = books.filter(book => cart[book.id]);
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const subtotal = cartItems.reduce((sum, book) => sum + book.price * cart[book.id], 0);

  const goShop = () => { setView('shop'); setSelected(null); setMobileMenu(false); window.scrollTo({top:0,behavior:'smooth'}); };
  const openProduct = (book: Book) => { setSelected(book); setView('product'); window.scrollTo({top:0,behavior:'smooth'}); };
  const openAccount = async () => {
    setView('account'); setMobileMenu(false);
    if (!user) { setAuthOpen(true); return; }
    try { const [profile, history] = await Promise.all([request<any>('/api/account'), request<Order[]>('/api/orders')]); setAccount(profile); setOrders(history); }
    catch (error) { notify((error as Error).message); }
  };
  const openAdmin = async () => {
    try {
      const [dashboard, team] = await Promise.all([request('/api/admin'), request('/api/staff')]);
      setAdmin(dashboard); setStaff(team); setView('admin'); setMobileMenu(false);
    } catch (error) { notify((error as Error).message); }
  };
  const addToCart = (book: Book) => {
    setCart(current => ({...current, [book.id]: Math.min((current[book.id] || 0) + 1, book.digital ? 1 : Math.min(10, book.stock))}));
    notify('Livro adicionado à sacola. Boa escolha!'); setCartOpen(true);
  };
  const updateQty = (id: number, amount: number) => setCart(current => {
    const next = {...current}; const book = books.find(item => item.id === id);
    const qty = Math.min(10, book?.digital ? 1 : book?.stock || 10, Math.max(0, (next[id] || 0) + amount));
    if (qty) next[id] = qty; else delete next[id];
    return next;
  });
  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') || '');
    const password = String(data.get('password') || '');
    try {
      if (authMode === 'recover' && !window.location.hash.startsWith('#reset=')) {
        await request('/api/recover', {email}); notify('Se o e-mail estiver cadastrado, enviaremos as instruções.'); setAuthOpen(false); return;
      }
      if (window.location.hash.startsWith('#reset=')) {
        await request('/api/reset', {token:window.location.hash.slice(7), password});
        history.replaceState(null, '', window.location.pathname); setAuthMode('login'); notify('Senha atualizada. Entre novamente.');
      } else {
        const result = await request<User>(authMode === 'register' ? '/api/register' : '/api/login', {email,password});
        setUser(result); setAuthOpen(false); await refresh(); if (view === 'account') { const [profile, history] = await Promise.all([request<any>('/api/account'), request<Order[]>('/api/orders')]); setAccount(profile); setOrders(history); } notify(authMode === 'register' ? 'Conta criada com sucesso!' : 'Bem-vindo de volta!');
      }
    } catch(error) { notify((error as Error).message); }
    finally { setBusy(false); }
  };
  const checkout = async () => {
    if (!user) { setCartOpen(false); setAuthOpen(true); return; }
    const form = document.querySelector<HTMLFormElement>('#checkout-form');
    if (!form || !form.reportValidity()) return;
    const data = new FormData(form);
    setBusy(true);
    try {
      const result = await request<{id:number;total:number}>('/api/checkout', {
        items:cartItems.map(book => ({id:book.id,qty:cart[book.id]})),
        cep:String(data.get('cep') || ''), address:String(data.get('address') || ''),
        idem:crypto.randomUUID(), coupon:String(data.get('coupon') || ''),
      });
      setCart({}); setCartOpen(false); notify(`Pedido #${result.id} criado · ${money(result.total)}`);
      await openAccount();
    } catch(error) { notify((error as Error).message); }
    finally { setBusy(false); }
  };
  const guestCheckout = async () => {
    const form = document.querySelector<HTMLFormElement>('#checkout-form');
    if (!form || !form.reportValidity()) return;
    const data = new FormData(form);
    setBusy(true);
    try {
      await request('/api/guest', { email: String(data.get('email') || '') });
      const me = await refresh();
      if (!me) throw new Error('Não foi possível iniciar a sessão de visitante.');
      const result = await request<{id:number;total:number}>('/api/checkout', {
        items:cartItems.map(book => ({id:book.id,qty:cart[book.id]})),
        cep:String(data.get('cep') || ''), address:String(data.get('address') || ''),
        idem:crypto.randomUUID(), coupon:String(data.get('coupon') || ''),
      });
      setCart({}); setCartOpen(false); notify(`Pedido #${result.id} criado · ${money(result.total)}`);
      const [profile, history] = await Promise.all([request<any>('/api/account'), request<Order[]>('/api/orders')]);
      setAccount(profile); setOrders(history); setView('account');
    } catch(error) { notify((error as Error).message); }
    finally { setBusy(false); }
  };
  const logout = async () => { try { await request('/api/logout', {}); setUser(null); setAccount(null); setOrders([]); goShop(); notify('Você saiu da sua conta.'); } catch(error) { notify((error as Error).message); } };

  return <div className="app-shell">
    <div className="announcement"><span>✦</span> Uma boa história merece um lugar na sua estante. <a href="#catalogo" onClick={goShop}>Descubra a seleção</a></div>
    <header className="site-header">
      <button className="mobile-toggle icon-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Abrir menu">☰</button>
      <button className="brand" onClick={goShop} aria-label="Livraria Online, início"><span className="brand-symbol">L<span>O</span></span><span className="brand-name">livraria<span>online</span></span></button>
      <nav className={mobileMenu ? 'main-nav nav-open' : 'main-nav'}>
        <button className={view === 'shop' || view === 'product' ? 'nav-active' : ''} onClick={goShop}>Início</button>
        <a href="#catalogo" onClick={goShop}>Livros</a>
        <a href="#sobre" onClick={goShop}>Nossa curadoria</a>
        {user && <button className={view === 'account' ? 'nav-active' : ''} onClick={openAccount}>Minha conta</button>}
        {user && ['admin','operador'].includes(user.role) && <button onClick={openAdmin}>Painel</button>}
      </nav>
      <div className="header-actions">
        <button className="icon-button search-trigger" aria-label="Buscar" onClick={() => {goShop(); document.getElementById('book-search')?.focus();}}>⌕</button>
        <button className="account-trigger" onClick={user ? openAccount : () => setAuthOpen(true)}><span className="user-icon">♙</span><span>{user ? 'Minha conta' : 'Entrar'}</span></button>
        <button className="bag-trigger" onClick={() => setCartOpen(true)} aria-label="Abrir sacola">♧ <span>Sacola</span><b>{cartCount}</b></button>
      </div>
    </header>

    <main>
      {view === 'shop' && <>
        <section className="hero-section">
          <div className="hero-copy">
            <span className="eyebrow"><i /> LEITURAS QUE FICAM</span>
            <h1>Encontre a próxima história que vai <em>morar em você.</em></h1>
            <p>Uma curadoria feita com carinho para quem acredita que cada livro abre uma porta para um mundo inteiro.</p>
            <div className="hero-actions"><a className="button button-dark" href="#catalogo">Explorar livros <span>↗</span></a><span className="hero-note">Novas descobertas, sempre.</span></div>
            <div className="hero-proof"><div className="proof-avatars"><span>✦</span><span>✺</span><span>❋</span></div><span>Histórias para todos os momentos</span></div>
          </div>
          <div className="hero-art" aria-label="Composição artística de livros">
            <div className="sun-disc" /><div className="hero-leaf leaf-one">✳</div><div className="hero-leaf leaf-two">✳</div>
            <div className="hero-book book-back"><small>UMA VIAGEM</small><strong>O prazer<br/>de ler.</strong><span>EDIÇÃO ESPECIAL</span></div>
            <div className="hero-book book-front"><small>CLUBE DE LEITURA</small><strong>Entre<br/>mundos.</strong><span>HISTÓRIAS QUE TRANSFORMAM</span></div>
            <div className="hero-stamp">LER É<br/>VIVER<br/><b>✦</b></div>
          </div>
        </section>
        <section className="benefit-strip">
          <div><span>✧</span><p><b>Curadoria especial</b><small>Livros escolhidos a dedo</small></p></div>
          <div><span>⌂</span><p><b>Compra segura</b><small>Seus dados protegidos</small></p></div>
          <div><span>♡</span><p><b>Feito para leitores</b><small>Uma experiência acolhedora</small></p></div>
        </section>
        <section className="catalog-section" id="catalogo">
          <div className="section-heading"><div><span className="eyebrow">O QUE VAI PARA SUA ESTANTE</span><h2>Livros para <em>descobrir.</em></h2></div><span className="book-count">{filtered.length} títulos selecionados</span></div>
          <div className="catalog-toolbar">
            <label className="search-box"><span>⌕</span><input id="book-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Busque por título, autor ou assunto..." /></label>
            <div className="filter-controls"><label className="sort-select"><span>Ordenar:</span><select value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Destaques</option><option value="title">Nome A–Z</option><option value="price-low">Menor preço</option><option value="price-high">Maior preço</option></select></label><label className="sort-select"><span>Editora:</span><select value={publisher} onChange={event => setPublisher(event.target.value)}>{publishers.map(item=><option key={item}>{item}</option>)}</select></label><label className="max-price"><span>Até R$</span><input type="number" min="0" step="0.01" value={maxPrice} onChange={event=>setMaxPrice(event.target.value)} placeholder="—"/></label><label className="availability-toggle"><input type="checkbox" checked={availableOnly} onChange={event=>setAvailableOnly(event.target.checked)}/> Disponíveis</label></div>
          </div>
          <div className="genre-list">{genres.map(item => <button key={item} className={genre === item ? 'genre-active' : ''} onClick={() => setGenre(item)}>{item}</button>)}</div>
          {filtered.length ? <div className="book-grid">{filtered.map(book => <article className="book-card" key={book.id}>
            <button className="book-visual" onClick={() => openProduct(book)} aria-label={`Ver ${book.title}`}><BookCover book={book}/>{book.digital ? <span className="format-tag">E-book</span> : book.stock < 3 ? <span className="format-tag">Últimas unidades</span> : null}</button>
            <div className="book-info"><span className="book-genre">{book.genre || 'Literatura'}</span><button className="book-title" onClick={() => openProduct(book)}>{book.title}</button><span className="book-author">{book.author}</span><div className="book-buy"><strong>{money(book.price)}</strong><button onClick={() => addToCart(book)} disabled={!book.digital && !book.stock} aria-label={`Adicionar ${book.title} à sacola`}>＋</button></div></div>
          </article>)}</div> : <div className="empty-state"><span>⌕</span><h3>Nenhum livro por aqui.</h3><p>Tente outro termo ou escolha uma categoria diferente.</p><button className="button button-outline" onClick={() => {setQuery('');setGenre('Todos');setPublisher('Todas');setMaxPrice('');setAvailableOnly(false);}}>Limpar filtros</button></div>}
        </section>
        <section className="editorial-section" id="sobre"><div className="editorial-mark">“</div><div><span className="eyebrow">MAIS DO QUE UMA LIVRARIA</span><h2>Um livro nunca é só um livro. É um <em>começo.</em></h2><p>Acreditamos no poder das palavras, nas ideias que atravessam gerações e nas pequenas descobertas que fazem a vida ficar maior.</p></div><span className="editorial-flower">✳</span></section>
      </>}
      {view === 'product' && selected && <section className="detail-section"><button className="back-link" onClick={goShop}>← Voltar para a seleção</button><div className="detail-layout"><div className="detail-cover"><BookCover book={selected} large/></div><div className="detail-copy"><span className="eyebrow">{selected.genre || 'LITERATURA'}</span><h1>{selected.title}</h1><p className="detail-author">por {selected.author}</p><p className="detail-description">{selected.description || 'Uma leitura especial esperando para fazer parte da sua história.'}</p><div className="detail-meta"><span>Editora <b>{selected.publisher || '—'}</b></span><span>Formato <b>{selected.format || (selected.digital ? 'Digital' : 'Físico')}</b></span><span>ISBN <b>{selected.isbn || '—'}</b></span></div><div className="detail-price">{money(selected.price)} <small>à vista</small></div><button className="button button-dark button-wide" disabled={!selected.digital && !selected.stock} onClick={() => addToCart(selected)}>Adicionar à sacola <span>＋</span></button><p className="secure-note">♧ Compra protegida · Estoque atualizado em tempo real</p></div></div></section>}
      {view === 'account' && <section className="account-section"><div className="section-heading"><div><span className="eyebrow">SEU ESPAÇO DE LEITURA</span><h2>Minha <em>conta.</em></h2></div><button className="button button-outline" onClick={logout}>Sair da conta</button></div>{account ? <><div className="account-panel"><h3>Olá, {account.name || user?.email?.split('@')[0]}.</h3><p>Seus pedidos e conversas em um só lugar.</p><form className="profile-form" onSubmit={async event => {event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/profile',{name:data.get('name'),phone:data.get('phone')});notify('Perfil atualizado.');}catch(error){notify((error as Error).message);}}}><label>Nome<input name="name" defaultValue={account.name || ''}/></label><label>Telefone<input name="phone" defaultValue={account.phone || ''}/></label><button className="button button-dark">Salvar dados</button></form></div><div className="account-columns"><div><h3>Seus pedidos</h3>{orders.length ? orders.map(order => <article className="order-card" key={order.id}><div className="order-top"><b>Pedido #{order.id}</b><span className={`status status-${order.status}`}>{order.status.replaceAll('_',' ')}</span></div><p>{order.items.map(item => `${item.qty} × ${item.title}`).join(' · ')}</p><strong>{money(order.total)}</strong>{order.tracking && <p>Rastreio: {order.tracking}</p>}{order.status === 'aguardando' && <div className="inline-actions"><button onClick={async()=>{await request('/api/cancel',{order:order.id});await openAccount();notify('Pedido cancelado.');}}>Cancelar</button><button onClick={async()=>{await request('/api/simulate',{order:order.id});await openAccount();notify('Pagamento de teste confirmado.');}}>Simular pagamento</button></div>}{order.items.filter(item=>item.digital && ['pago','separacao','enviado','entregue'].includes(order.status)).map(item=><a key={item.id} className="download-link" href={API+`/api/download?book=${item.id}`} onClick={event=>{event.preventDefault();void request<Blob>(`/api/download?book=${item.id}`).then(blob=>{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`livro-${item.id}.txt`;a.click();URL.revokeObjectURL(url);}).catch(error=>notify(error.message));}}>Baixar e-book ↓</a>)}{account.returns?.some((item:any)=>item.order_id===order.id) && <p>Devolução: {account.returns.find((item:any)=>item.order_id===order.id).status}</p>}{order.status==='entregue' && !account.returns?.some((item:any)=>item.order_id===order.id) && <form className="return-form" onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/return',{order:order.id,reason:data.get('reason')});await openAccount();notify('Solicitação de devolução enviada.');}catch(error){notify((error as Error).message);}}}><input name="reason" placeholder="Motivo da devolução" required/><button>Solicitar devolução</button></form>}</article>) : <p className="muted">Seus pedidos aparecerão aqui.</p>}</div><div><h3>Fale com a gente</h3><form className="ticket-form" onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/ticket',{text:data.get('message')});await openAccount();notify('Mensagem enviada.');}catch(error){notify((error as Error).message);}}}><textarea name="message" placeholder="Como podemos ajudar?" required/><button className="button button-dark">Enviar mensagem</button></form>{account.tickets?.map((ticket:any)=><div className="ticket-card" key={ticket.id}><b>Chamado #{ticket.id}</b><p>{ticket.text}</p><small>{ticket.reply || 'Aguardando resposta da equipe'}</small></div>)}</div></div></> : <div className="empty-state"><p>Entre para acompanhar seus pedidos e sua biblioteca.</p><button className="button button-dark" onClick={()=>setAuthOpen(true)}>Entrar na conta</button></div>}</section>}
      {view === 'admin' && admin && <section className="admin-section"><div className="section-heading"><div><span className="eyebrow">CENTRAL DE OPERAÇÕES</span><h2>Painel <em>administrativo.</em></h2></div><button className="button button-outline" onClick={goShop}>Voltar à loja</button></div><div className="stats-grid"><div><small>Receita confirmada</small><b>{money(admin.revenue)}</b></div><div><small>Livros cadastrados</small><b>{admin.books.length}</b></div><div><small>Pedidos recentes</small><b>{admin.orders.length}</b></div><div><small>Estoque baixo</small><b>{admin.low.length}</b></div></div><div className="admin-grid"><div className="admin-panel"><h3>Catálogo</h3><form key={editingBook?.id || 'new'} onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);const payload=Object.fromEntries(data.entries()) as any;payload.id=payload.id?Number(payload.id):null;payload.price=Math.round(Number(payload.price)*100);payload.stock=Number(payload.stock);payload.digital=data.get('digital')==='on';payload.active=data.get('active')==='on';try{await request('/api/admin/book',payload);const [dash,team]=await Promise.all([request('/api/admin'),request('/api/staff')]);setAdmin(dash);setStaff(team);setEditingBook(null);notify('Livro salvo.');}catch(error){notify((error as Error).message);}}}><label>Editar livro<select name="id" defaultValue={editingBook?.id || ''} onChange={event=>setEditingBook(admin.books.find((book:Book)=>book.id===Number(event.target.value)) || null)}><option value="">Novo livro</option>{admin.books.map((book:Book)=><option key={book.id} value={book.id}>{book.title}</option>)}</select></label>{[['title','Título'],['author','Autor'],['genre','Gênero'],['description','Descrição'],['isbn','ISBN'],['publisher','Editora'],['edition','Edição'],['format','Formato'],['price','Preço em reais'],['stock','Estoque']].map(([name,label])=><label key={name}>{label}<input name={name} defaultValue={name==='price' ? (editingBook ? (editingBook.price/100).toFixed(2) : '') : ((editingBook as any)?.[name] ?? '')} required={['title','author','genre','price','stock'].includes(name)} type={name==='price'||name==='stock'?'number':'text'} step={name==='price'?'0.01':undefined}/></label>)}<label className="check-label"><input type="checkbox" name="digital" defaultChecked={!!editingBook?.digital} disabled={!!editingBook}/> E-book</label><label className="check-label"><input type="checkbox" name="active" defaultChecked={editingBook ? !!editingBook.active : true}/> Ativo</label><button className="button button-dark">Salvar livro</button></form><h4>Estoque baixo</h4>{admin.low.map((book:any)=><p key={book.title}>{book.title} · {book.stock} un.</p>)}</div><div className="admin-panel"><h3>Pedidos recentes</h3>{admin.orders.map((order:Order)=><article className="order-card" key={order.id}><div className="order-top"><b>Pedido #{order.id}</b><span className="status">{order.status}</span></div><p>{order.items?.map(item=>`${item.qty} × ${item.title}`).join(' · ')}</p><strong>{money(order.total)}</strong><form className="admin-order-form" onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/admin/status',{order:order.id,status:data.get('status'),tracking:data.get('tracking')});const dash=await request('/api/admin');setAdmin(dash);notify('Pedido atualizado.');}catch(error){notify((error as Error).message);}}}><select name="status">{['separacao','enviado','entregue','cancelado','reembolsado'].map(status=><option key={status}>{status}</option>)}</select><input name="tracking" placeholder="Código de rastreio" defaultValue={order.tracking || ''}/><button>Atualizar</button></form></article>)}</div></div><div className="admin-panel staff-panel"><h3>Atendimento e equipe</h3><div className="admin-grid"><div><h4>Chamados</h4>{staff?.tickets?.map((ticket:any)=><form className="staff-row" key={ticket.id} onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/staff/reply',{id:ticket.id,reply:data.get('reply')});setStaff(await request('/api/staff'));notify('Resposta enviada.');}catch(error){notify((error as Error).message);}}}><span>{ticket.email}: {ticket.text}</span><input name="reply" placeholder="Resposta" required/><button>Responder</button></form>)}</div><div><h4>Devoluções</h4>{staff?.returns?.map((item:any)=><div className="staff-row" key={item.order_id}><span>Pedido #{item.order_id}: {item.reason}</span><button onClick={async()=>{await request('/api/staff/return',{order:item.order_id,approve:true});setStaff(await request('/api/staff'));}}>Aprovar</button><button onClick={async()=>{await request('/api/staff/return',{order:item.order_id});setStaff(await request('/api/staff'));}}>Recusar</button></div>)}</div></div>{staff?.clients?.length>0 && <><h4>Clientes e permissões</h4>{staff.clients.map((client:any)=><div className="staff-row" key={client.id}><span>{client.email}</span><select defaultValue={client.role} onChange={async event=>{try{await request('/api/staff/role',{id:client.id,role:event.target.value});notify('Permissão atualizada.');}catch(error){notify((error as Error).message);}}}>{['cliente','operador','admin','bloqueado'].map(role=><option key={role}>{role}</option>)}</select></div>)}</>}
<div className="admin-grid admin-tools">
  <div><h4>Organizar catálogo</h4><form onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/staff/tag',{kind:data.get('kind'),old:data.get('old'),name:data.get('name')});setStaff(await request('/api/staff'));notify('Categoria atualizada.');}catch(error){notify((error as Error).message);}}}><label>Tipo<select name="kind"><option value="genre">Gênero</option><option value="author">Autor</option><option value="publisher">Editora</option></select></label><label>Nome atual<input name="old" placeholder="Deixe vazio para criar"/></label><label>Novo nome<input name="name" placeholder="Deixe vazio para excluir"/></label><button>Salvar categoria</button></form><p className="tag-cloud">{staff?.tags?.map((tag:any)=>tag.name).join(' · ')}</p></div>
  <div><h4>Medidas para frete</h4><form onSubmit={async event=>{event.preventDefault();const data=new FormData(event.currentTarget as HTMLFormElement);try{await request('/api/staff/shipping',{id:Number(data.get('id')),weight:Number(data.get('weight')),length:Number(data.get('length')),width:Number(data.get('width')),height:Number(data.get('height'))});notify('Dimensões atualizadas.');}catch(error){notify((error as Error).message);}}}><label>Livro<select name="id">{admin.books.filter((book:Book)=>!book.digital).map((book:Book)=><option key={book.id} value={book.id}>{book.title}</option>)}</select></label><div className="measure-grid"><label>Peso (g)<input name="weight" type="number" min="1" defaultValue="300" required/></label><label>Comprimento<input name="length" type="number" min="1" defaultValue="21" required/></label><label>Largura<input name="width" type="number" min="1" defaultValue="14" required/></label><label>Altura<input name="height" type="number" min="1" defaultValue="3" required/></label></div><button>Salvar medidas</button></form></div>
</div>
<h4>Auditoria recente</h4>{admin.audit?.map((entry:any)=><div className="staff-row" key={entry.id}><span>{new Date(entry.at).toLocaleString('pt-BR')} · {entry.actor}</span><b>{entry.action}</b></div>)}</div></section>}
    </main>
    <footer className="site-footer"><div className="footer-main"><button className="brand footer-brand" onClick={goShop}><span className="brand-symbol">L<span>O</span></span><span className="brand-name">livraria<span>online</span></span></button><p>Histórias que aproximam. Ideias que permanecem.</p><div><a href="#catalogo" onClick={goShop}>Explorar livros</a><a href="mailto:contato@livrariaonline.com.br">Fale com a gente</a></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Livraria Online</span><span>Feita para quem ama ler. ✦</span></div></footer>

    {cartOpen && <div className="overlay" onMouseDown={event=>{if(event.target===event.currentTarget)setCartOpen(false);}}><aside className="side-drawer"><div className="drawer-head"><div><span className="eyebrow">SUA PRÓXIMA LEITURA</span><h2>Sacola <em>de livros.</em></h2></div><button className="icon-button" onClick={()=>setCartOpen(false)}>×</button></div>{cartItems.length ? <><div className="drawer-items">{cartItems.map(book=><div className="drawer-item" key={book.id}><div className="mini-cover"><BookCover book={book}/></div><div className="drawer-item-info"><b>{book.title}</b><small>{book.author}</small><strong>{money(book.price)}</strong><div className="quantity"><button onClick={()=>updateQty(book.id,-1)}>−</button><span>{cart[book.id]}</span><button onClick={()=>updateQty(book.id,1)}>＋</button></div></div><button className="remove-item" onClick={()=>updateQty(book.id,-cart[book.id])}>×</button></div>)}</div><div className="drawer-checkout"><div className="subtotal"><span>Subtotal</span><b>{money(subtotal)}</b></div><p>Frete calculado na próxima etapa.</p><form id="checkout-form" onSubmit={event=>{event.preventDefault();void checkout();}}>{!user && <label>E-mail para continuar como visitante<input name="email" type="email" placeholder="voce@email.com" required/></label>}{cartItems.some(book => !book.digital) && <><label>CEP<input name="cep" placeholder="00000-000" required pattern="[0-9]{5}-?[0-9]{3}"/></label><label>Endereço<input name="address" placeholder="Rua, número, complemento" required/></label></>}<label>Cupom<input name="coupon" placeholder="Código promocional"/></label>{!user && <button type="button" className="button button-outline button-wide" disabled={busy} onClick={()=>void guestCheckout()}>Continuar como visitante</button>}<button className="button button-dark button-wide" disabled={busy}>{busy?'Processando...':user?'Finalizar pedido':'Entrar para continuar'}</button></form></div></> : <div className="empty-state drawer-empty"><span>♧</span><h3>Sua sacola está vazia.</h3><p>Tem uma história esperando por você.</p><button className="button button-dark" onClick={()=>{setCartOpen(false);goShop();}}>Explorar livros</button></div>}</aside></div>}

    {authOpen && <div className="overlay auth-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)setAuthOpen(false);}}><section className="auth-modal"><button className="icon-button modal-close" onClick={()=>setAuthOpen(false)}>×</button><span className="eyebrow">BOM TER VOCÊ POR AQUI</span><h2>{authMode==='register'?'Crie sua conta.':authMode==='recover'?'Recupere seu acesso.':'Entre no seu universo.'}</h2><p>{authMode==='register'?'Guarde seus pedidos e acompanhe cada nova leitura.':authMode==='recover'?'Vamos ajudar você a voltar para sua biblioteca.':'Acesse seus pedidos e continue de onde parou.'}</p><form onSubmit={submitAuth}>{!window.location.hash.startsWith('#reset=') && <label>E-mail<input name="email" type="email" required autoComplete="email"/></label>}{(authMode==='login'||authMode==='register'||window.location.hash.startsWith('#reset=')) && <label>{window.location.hash.startsWith('#reset=')?'Nova senha':'Senha'}<input name="password" type="password" required minLength={8} autoComplete={authMode==='register'?'new-password':'current-password'}/></label>}<button className="button button-dark button-wide" disabled={busy}>{busy?'Aguarde...':window.location.hash.startsWith('#reset=')?'Atualizar senha':authMode==='recover'?'Enviar instruções':authMode==='register'?'Criar conta':'Entrar'}</button></form><div className="auth-links">{authMode!=='login' && <button onClick={()=>setAuthMode('login')}>Já tenho conta</button>}{authMode!=='register' && <button onClick={()=>setAuthMode('register')}>Criar conta</button>}{authMode!=='recover' && <button onClick={()=>setAuthMode('recover')}>Esqueci minha senha</button>}</div></section></div>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
