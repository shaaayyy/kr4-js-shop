import React from 'react';
import { useShop, find } from '../store';
import { Card } from '../shop';

const featured = [
  'korg-minilogue-xd',
  'arturia-minifreak',
  'novation-bass-station-ii',
  'yamaha-reface-cs',
];

export function FeaturedProducts() {
  return (
    <div className="products-grid">
      {featured.map((id) => (
        <Card key={id} item={find(id)} />
      ))}
    </div>
  );
}

export function SupportButton() {
  const { setChatOpen } = useShop();
  return (
    <button className="button" type="button" onClick={() => setChatOpen(true)}>
      Открыть чат
    </button>
  );
}
