<template>
  <div class="presence-list">
    <h3>Here</h3>
    <ul>
      <li v-for="id in presence" :key="id" class="presence-item">Shade {{ id }}</li>
    </ul>
    <p v-if="presence.length === 0" class="empty">No one else here.</p>
  </div>
</template>

<script setup>
defineProps({
  presence: { type: Array, default: () => [] },
})
</script>

<style scoped>
.presence-list {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #333;
}
.presence-list h3 {
  font-size: 0.9rem;
  margin: 0 0 0.5rem 0;
  color: #888;
}
.presence-list ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
.presence-item {
  font-size: 0.9rem;
  padding: 0.2rem 0;
}
.empty {
  font-size: 0.85rem;
  color: #666;
  margin: 0;
}
</style>
