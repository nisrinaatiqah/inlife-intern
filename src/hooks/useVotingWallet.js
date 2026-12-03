import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

export function useVotingWallet() {
  const [user, setUser] = useState(null);
  const [availableVotes, setAvailableVotes] = useState(0);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [voting, setVoting] = useState({ event: null, categories: [] });
  const [paymentConfig, setPaymentConfig] = useState({ midtransEnabled: false, midtransClientKey: '', snapJsUrl: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const [auth, productList, votingData, config] = await Promise.all([api.getAuth(), api.getProducts(), api.getVoting(), api.getConfig()]);
    const me = auth.user ? await api.getMe() : null;
    setUser(auth.user);
    setAvailableVotes(me?.availableVotes || 0);
    setOrders(me?.orders || []);
    setProducts(productList);
    setVoting(votingData);
    setPaymentConfig(config);
    setError('');
  }, []);

  useEffect(() => {
    refresh().catch((caught) => setError(caught.message)).finally(() => setLoading(false));
  }, [refresh]);

  const authenticate = async (mode, form) => {
    setError('');
    const result = await api.auth(mode, form);
    await refresh();
    return result;
  };
  const logout = async () => { await api.logout(); await refresh(); };
  const orderProduct = async (productId) => { setError(''); const order = await api.createOrder(productId); await refresh().catch(() => {}); return order; };
  const refreshOrder = (orderId) => api.getOrder(orderId);
  const markOrderReceived = async (orderId) => { const result = await api.receiveOrder(orderId); await refresh(); return result; };
  const castVote = async (categoryId, candidateId, amount) => { const result = await api.castVote(categoryId, candidateId, amount); await refresh(); return result; };

  return { user, availableVotes, orders, products, voting, paymentConfig, loading, error, refresh, authenticate, logout, orderProduct, refreshOrder, markOrderReceived, castVote };
}
