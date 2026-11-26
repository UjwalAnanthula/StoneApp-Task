using System.Text.Json;
using CounterQuote.Api.Data;
using CounterQuote.Api.Models;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

string dataFolder = Path.GetFullPath(builder.Configuration["DataFolder"] ?? "data", builder.Environment.ContentRootPath);
Directory.CreateDirectory(dataFolder);
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite($"Data Source={Path.Combine(dataFolder, "app.db")}"));

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();

    if (!db.Jobs.Any())
    {
        db.Jobs.AddRange(
            new Job { CustomerName = "Sample: Kitchen", Material = "quartz-2", Drawing = SampleDrawings.Kitchen, CreatedDate = DateTime.UtcNow },
            new Job { CustomerName = "Sample: Bathroom", Material = "marble", Drawing = SampleDrawings.Bathroom, CreatedDate = DateTime.UtcNow },
            new Job { CustomerName = "Sample: Angled kitchen", Material = "granite-2", Drawing = SampleDrawings.AngledKitchen, CreatedDate = DateTime.UtcNow });
        db.SaveChanges();
    }
}

app.UseSwagger();
app.UseSwaggerUI();
app.MapControllers();
app.Run();

static class SampleDrawings
{
    // An L along two walls with a sink and cooktop, plus an island with rounded corners.
    public static readonly JsonElement Kitchen = JsonSerializer.Deserialize<JsonElement>("""
        {
          "version": 1, "edgeProfile": "half-bullnose", "splashHeight": 4, "tearOut": true,
          "pieces": [
            {
              "id": "perimeter", "name": "Perimeter", "rotation": 0,
              "legs": [ { "length": 132, "depth": 25.5, "turn": 90 }, { "length": 108, "depth": 25.5, "turn": 0 } ],
              "edges": { "back-0": "splash", "back-1": "splash", "front-0": "finished", "front-1": "finished", "end-start": "wall", "end-end": "finished" },
              "corners": { "end-front": "radius" },
              "cutouts": [
                { "id": "sink", "type": "undermount", "leg": 0, "offset": 60, "faucetHoles": 3 },
                { "id": "cooktop", "type": "cooktop", "leg": 1, "offset": 72, "faucetHoles": 0 }
              ]
            },
            {
              "id": "island", "name": "Island", "rotation": 0,
              "legs": [ { "length": 96, "depth": 42, "turn": 0 } ],
              "edges": { "back-0": "finished", "front-0": "finished", "end-start": "finished", "end-end": "finished" },
              "corners": { "start-back": "radius", "end-back": "radius", "end-front": "radius", "start-front": "radius" },
              "cutouts": []
            }
          ]
        }
        """);

    // Four legs: a wall run, a 45° angled sink corner, a second wall, and a deeper peninsula for seating.
    public static readonly JsonElement AngledKitchen = JsonSerializer.Deserialize<JsonElement>("""
        {
          "version": 1, "edgeProfile": "bevel", "splashHeight": 4, "tearOut": false,
          "pieces": [
            {
              "id": "perimeter", "name": "Perimeter", "rotation": 0,
              "legs": [
                { "length": 96, "depth": 25.5, "turn": 45 },
                { "length": 60, "depth": 25.5, "turn": 45 },
                { "length": 84, "depth": 25.5, "turn": 90 },
                { "length": 72, "depth": 30, "turn": 0 }
              ],
              "edges": {
                "back-0": "splash", "back-1": "splash", "back-2": "splash", "back-3": "finished",
                "front-0": "finished", "front-1": "finished", "front-2": "finished", "front-3": "finished",
                "end-start": "wall", "end-end": "finished"
              },
              "corners": { "end-front": "radius", "end-back": "radius" },
              "cutouts": [
                { "id": "sink", "type": "undermount", "leg": 1, "offset": 30, "faucetHoles": 1 },
                { "id": "cooktop", "type": "cooktop", "leg": 0, "offset": 45, "faucetHoles": 0 }
              ]
            }
          ]
        }
        """);

    // A double vanity between a wall and an open end, with a side splash.
    public static readonly JsonElement Bathroom = JsonSerializer.Deserialize<JsonElement>("""
        {
          "version": 1, "edgeProfile": "eased", "splashHeight": 4, "tearOut": false,
          "pieces": [
            {
              "id": "vanity", "name": "Double vanity", "rotation": 0,
              "legs": [ { "length": 61, "depth": 22, "turn": 0 } ],
              "edges": { "back-0": "splash", "front-0": "finished", "end-start": "splash", "end-end": "finished" },
              "corners": { "end-front": "radius" },
              "cutouts": [
                { "id": "sink-1", "type": "vanity", "leg": 0, "offset": 16, "faucetHoles": 1 },
                { "id": "sink-2", "type": "vanity", "leg": 0, "offset": 45, "faucetHoles": 1 }
              ]
            }
          ]
        }
        """);
}
