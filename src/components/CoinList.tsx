import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, StarOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { Coin } from '../types';
import { useFavorites } from '../hooks/useFavorites';

interface Props {
  coins: Coin[];
}

export function CoinList({ coins }: Props) {
  const [search, setSearch] = useState('');
  const { favorites, toggleFavorite } = useFavorites();

  const filteredCoins = coins.filter((coin) =>
    coin.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="w-full">
      <div className="mb-6">
        <input
          type="text"
          placeholder="Search coins..."
          className="w-full p-3 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left border-b dark:border-gray-700">
              <th className="p-4">Favorite</th>
              <th className="p-4">Name</th>
              <th className="p-4">Price</th>
              <th className="p-4">24h Change</th>
              <th className="p-4">Market Cap</th>
            </tr>
          </thead>
          <tbody>
            {filteredCoins.map((coin) => (
              <motion.tr
                key={coin.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <td className="p-4">
                  <button onClick={() => toggleFavorite(coin.id)}>
                    {favorites.includes(coin.id) ? (
                      <Star className="text-yellow-500" />
                    ) : (
                      <StarOff className="text-gray-400" />
                    )}
                  </button>
                </td>
                <td className="p-4">
                  <Link
                    to={`/coin/${coin.id}`}
                    className="flex items-center gap-2"
                  >
                    <img
                      src={coin.image}
                      alt={coin.name}
                      className="w-6 h-6 rounded-full"
                    />
                    <span>{coin.name}</span>
                    <span className="text-gray-500">({coin.symbol.toUpperCase()})</span>
                  </Link>
                </td>
                <td className="p-4">${coin.current_price.toLocaleString()}</td>
                <td
                  className={`p-4 ${
                    coin.price_change_percentage_24h > 0
                      ? 'text-green-500'
                      : 'text-red-500'
                  }`}
                >
                  {coin.price_change_percentage_24h.toFixed(2)}%
                </td>
                <td className="p-4">${coin.market_cap.toLocaleString()}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}