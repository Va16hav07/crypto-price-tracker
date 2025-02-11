import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { motion } from 'framer-motion';
import { getCoinDetails } from '../api/coinGecko';
import { CoinDetail as ICoinDetail } from '../types';

export function CoinDetail() {
  const { id } = useParams<{ id: string }>();
  const [coin, setCoin] = useState<ICoinDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      getCoinDetails(id)
        .then(setCoin)
        .finally(() => setLoading(false));
    }
  }, [id]);

  if (loading) {
    return <div className="text-center p-8">Loading...</div>;
  }

  if (!coin) {
    return <div className="text-center p-8">Coin not found</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-4xl mx-auto p-6"
    >
      <div className="flex items-center gap-4 mb-8">
        <img
          src={coin.image}
          alt={coin.name}
          className="w-16 h-16 rounded-full"
        />
        <div>
          <h1 className="text-3xl font-bold">{coin.name}</h1>
          <p className="text-gray-500">{coin.symbol.toUpperCase()}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">Price Statistics</h2>
          <div className="space-y-4">
            <div className="flex justify-between">
              <span>Current Price</span>
              <span className="font-semibold">
                ${coin.current_price.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>24h High</span>
              <span className="font-semibold">
                ${coin.high_24h.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>24h Low</span>
              <span className="font-semibold">
                ${coin.low_24h.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Market Cap</span>
              <span className="font-semibold">
                ${coin.market_cap.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md">
          <h2 className="text-xl font-semibold mb-4">Supply Information</h2>
          <div className="space-y-4">
            <div className="flex justify-between">
              <span>Circulating Supply</span>
              <span className="font-semibold">
                {coin.circulating_supply.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Total Supply</span>
              <span className="font-semibold">
                {coin.total_supply?.toLocaleString() || 'N/A'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md mb-8">
        <h2 className="text-xl font-semibold mb-4">About {coin.name}</h2>
        <p
          className="text-gray-600 dark:text-gray-300"
          dangerouslySetInnerHTML={{ __html: coin.description?.en || 'No description available.' }}
        />
      </div>
    </motion.div>
  );
}