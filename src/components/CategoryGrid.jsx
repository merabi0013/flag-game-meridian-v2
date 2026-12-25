import { categoriesByGroup } from '../utils/categories';
import { CategoryCard, WorldCard } from './CategoryCard';

export default function CategoryGrid({
  allCountries,
  tab,
  onTabChange,
  categoryId,
  onSelectCategory,
  countFor,
}) {
  const defs = categoriesByGroup(tab);

  return (
    <>
      <div className="tab-row" role="tablist" aria-label="Category groups">
        <button
          className={`tab-btn${tab === 'continent' ? ' active' : ''}`}
          role="tab"
          aria-selected={tab === 'continent'}
          onClick={() => onTabChange('continent')}
        >
          Continents
        </button>
        <button
          className={`tab-btn${tab === 'region' ? ' active' : ''}`}
          role="tab"
          aria-selected={tab === 'region'}
          onClick={() => onTabChange('region')}
        >
          Regions
        </button>
        <button
          className={`tab-btn${tab === 'us' ? ' active' : ''}`}
          role="tab"
          aria-selected={tab === 'us'}
          onClick={() => onTabChange('us')}
        >
          US States
        </button>
      </div>

      <WorldCard count={allCountries.length} selected={categoryId === 'world'} onClick={() => onSelectCategory('world')} />

      <div className="category-grid" aria-live="polite">
        {defs.map((def) => (
          <CategoryCard
            key={def.id}
            label={def.label}
            count={countFor(def.id)}
            selected={categoryId === def.id}
            onClick={() => onSelectCategory(def.id)}
          />
        ))}
      </div>
    </>
  );
}
