using System.Text.Json;
using CounterQuote.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace CounterQuote.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Job> Jobs => Set<Job>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // SQLite doesn't store the time zone, so mark dates as UTC when reading.
        modelBuilder.Entity<Job>().Property(j => j.CreatedDate)
            .HasConversion(v => v, v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

        // Store the drawing as JSON text; compare by text so EF notices when it changes.
        modelBuilder.Entity<Job>().Property(j => j.Drawing)
            .HasConversion(
                v => v.HasValue ? v.Value.GetRawText() : null,
                v => v == null ? null : JsonSerializer.Deserialize<JsonElement>(v, (JsonSerializerOptions?)null),
                new ValueComparer<JsonElement?>(
                    (a, b) => (a.HasValue ? a.Value.GetRawText() : null) == (b.HasValue ? b.Value.GetRawText() : null),
                    v => v.HasValue ? v.Value.GetRawText().GetHashCode() : 0,
                    v => v));
    }
}
